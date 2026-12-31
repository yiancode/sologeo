import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { and, eq, inArray } from "drizzle-orm";
import { nanoid } from "nanoid";
import { db } from "@/db";
import { user } from "@/db/schema/auth";
import { creditTransaction } from "@/db/schema/credits";
import { payments } from "@/db/schema/payments";
import { subscription } from "@/db/schema/subscriptions";
import { webhookEvent, webhookLog } from "@/db/schema/webhooks";
import { addCredits, getBalance } from "@/lib/ai/credits";
import { expireProPasses } from "./pro-pass";
import { handlePaymentWebhook } from "./webhook-handler";

const shouldRun = process.env.RUN_DB_INTEGRATION_TESTS === "1" && !!process.env.DATABASE_URL;
const SECRET = "day9-creem-webhook-secret";

function creemRequest(id: string, eventType: string, object: object, signature = true) {
  const body = JSON.stringify({ id, eventType, object });
  const headers = new Headers({ "content-type": "application/json" });
  if (signature)
    headers.set("creem-signature", createHmac("sha256", SECRET).update(body).digest("hex"));
  return new Request("https://app.test/api/webhooks/creem", { method: "POST", body, headers });
}

function checkout(
  userId: string,
  checkoutId: string,
  orderId = `${checkoutId}_order`,
  metadata?: Record<string, string>,
  amountPaid = 1900
) {
  return {
    id: checkoutId,
    order: { id: orderId, status: "paid", amount_paid: amountPaid, currency: "usd" },
    customer: `cus_${userId}`,
    product: "prod_pro",
    payment_method: "card",
    metadata: metadata ?? { userId, planKey: "pro", interval: "monthly", purchaseKind: "pro_pass" },
  };
}

function refund(
  checkoutId: string,
  orderId: string,
  refundId: string,
  amount = 1900,
  userId?: string
) {
  return {
    id: refundId,
    status: "succeeded",
    refund_amount: amount,
    refund_currency: "usd",
    checkout: {
      id: checkoutId,
      ...(userId
        ? { metadata: { userId, planKey: "pro", interval: "monthly", purchaseKind: "pro_pass" } }
        : {}),
    },
    order: { id: orderId, amount_paid: amount, currency: "usd" },
  };
}

function orderOnlyRefund(orderId: string, refundId: string, amount = 1900) {
  return {
    id: refundId,
    status: "succeeded",
    refund_amount: amount,
    refund_currency: "usd",
    // Creem can send the order as a bare id when checkout is omitted.
    order: orderId,
  };
}

function checkoutOnlyRefund(checkoutId: string, refundId: string, amount = 1900) {
  return {
    id: refundId,
    status: "succeeded",
    refund_amount: amount,
    refund_currency: "usd",
    checkout: { id: checkoutId },
  };
}

async function deliver(id: string, type: string, object: object) {
  return handlePaymentWebhook("creem", creemRequest(id, type, object));
}

async function setup(t: test.TestContext) {
  process.env.CREEM_WEBHOOK_SECRET = SECRET;
  delete process.env.RESEND_API_KEY;
  const userId = `itest_${nanoid()}`;
  const eventIds: string[] = [];
  await db.insert(user).values({ id: userId, name: "Day 9", email: `${userId}@example.test` });
  await addCredits(userId, 100, "register_gift", "integration seed");
  t.after(async () => {
    await db
      .delete(webhookLog)
      .where(and(eq(webhookLog.provider, "creem"), inArray(webhookLog.eventId, eventIds)));
    await db
      .delete(webhookEvent)
      .where(and(eq(webhookEvent.provider, "creem"), inArray(webhookEvent.eventId, eventIds)));
    await db.delete(payments).where(eq(payments.userId, userId));
    await db.delete(user).where(eq(user.id, userId));
  });
  return {
    userId,
    eventIds,
    send: async (id: string, type: string, object: object) => {
      eventIds.push(id);
      return deliver(id, type, object);
    },
  };
}

test(
  "Creem Pro pass is paid once and duplicate concurrent deliveries converge",
  { skip: !shouldRun },
  async (t) => {
    const { userId, send } = await setup(t);
    const checkoutId = `chk_${nanoid()}`;
    const payload = checkout(userId, checkoutId);
    const first = await send(`evt_${nanoid()}`, "checkout.completed", payload);
    assert.equal(first.status, 200);
    assert.equal(await getBalance(userId), 2100);
    const concurrent = await Promise.all(
      Array.from({ length: 6 }, () => send(`evt_${nanoid()}`, "checkout.completed", payload))
    );
    assert.ok(concurrent.every((response) => response.status >= 200 && response.status < 300));
    assert.equal(await getBalance(userId), 2100);
    assert.equal(
      (await db.select().from(subscription).where(eq(subscription.userId, userId))).length,
      1
    );
    assert.equal(
      (await db.select().from(payments).where(eq(payments.creemCheckoutId, checkoutId))).length,
      1
    );
    assert.deepEqual(await (await send("evt_same", "checkout.completed", payload)).json(), {
      received: true,
    });
    assert.deepEqual(await (await send("evt_same", "checkout.completed", payload)).json(), {
      received: true,
      duplicate: true,
    });
  }
);

test(
  "fresh concurrent checkout deliveries create one grant, pass, and payment",
  { skip: !shouldRun },
  async (t) => {
    const { userId, send } = await setup(t);
    const checkoutId = `chk_${nanoid()}`;
    const payload = checkout(userId, checkoutId);
    const responses = await Promise.all(
      Array.from({ length: 8 }, () => send(`evt_${nanoid()}`, "checkout.completed", payload))
    );
    assert.ok(responses.every((response) => response.status >= 200 && response.status < 300));
    assert.equal(await getBalance(userId), 2100);
    assert.equal(
      (
        await db.select().from(creditTransaction).where(eq(creditTransaction.userId, userId))
      ).filter((row) => row.type === "subscription_grant").length,
      1
    );
    assert.equal(
      (await db.select().from(subscription).where(eq(subscription.userId, userId))).length,
      1
    );
    assert.equal(
      (await db.select().from(payments).where(eq(payments.creemCheckoutId, checkoutId))).length,
      1
    );
  }
);

test(
  "refund after payment is scoped, idempotent, and keeps gift credits",
  { skip: !shouldRun },
  async (t) => {
    const { userId, send } = await setup(t);
    const checkoutId = `chk_${nanoid()}`;
    const orderId = `${checkoutId}_order`;
    await send(`evt_${nanoid()}`, "checkout.completed", checkout(userId, checkoutId, orderId));
    const refundId = `rf_${nanoid()}`;
    const response = await send(
      `evt_${nanoid()}`,
      "refund.created",
      refund(checkoutId, orderId, refundId, 1900, userId)
    );
    assert.equal(response.status, 200);
    assert.equal(await getBalance(userId), 100);
    assert.equal(
      (await db.select().from(subscription).where(eq(subscription.userId, userId)))[0]?.status,
      "canceled"
    );
    assert.equal(
      (await db.select().from(payments).where(eq(payments.creemCheckoutId, checkoutId)))[0]?.status,
      "refunded"
    );
    await send(
      `evt_${nanoid()}`,
      "refund.created",
      refund(checkoutId, orderId, refundId, 1900, userId)
    );
    assert.equal(await getBalance(userId), 100);
  }
);

test(
  "a refunded pass stays refunded when checkout.completed is redelivered with a new event id",
  { skip: !shouldRun },
  async (t) => {
    const { userId, send } = await setup(t);
    const checkoutId = `chk_${nanoid()}`;
    const orderId = `${checkoutId}_order`;
    await send(`evt_${nanoid()}`, "checkout.completed", checkout(userId, checkoutId, orderId));
    await send(
      `evt_${nanoid()}`,
      "refund.created",
      refund(checkoutId, orderId, `rf_${nanoid()}`, 1900, userId)
    );
    const [snapshot] = await db
      .select()
      .from(payments)
      .where(eq(payments.creemCheckoutId, checkoutId));
    assert.ok(snapshot);
    const redelivery = await send(
      `evt_${nanoid()}`,
      "checkout.completed",
      checkout(userId, checkoutId, orderId)
    );
    assert.equal(redelivery.status, 200);
    assert.equal(await getBalance(userId), 100);
    assert.equal(
      (await db.select().from(subscription).where(eq(subscription.userId, userId)))[0]?.status,
      "canceled"
    );
    const [payment] = await db
      .select()
      .from(payments)
      .where(eq(payments.creemCheckoutId, checkoutId));
    assert.deepEqual(payment, snapshot);
  }
);

test(
  "a paid pass stays identical when checkout.completed is redelivered with a new event id",
  { skip: !shouldRun },
  async (t) => {
    const { userId, send } = await setup(t);
    const checkoutId = `chk_${nanoid()}`;
    const orderId = `${checkoutId}_order`;
    await send(`evt_${nanoid()}`, "checkout.completed", checkout(userId, checkoutId, orderId));
    const [snapshot] = await db
      .select()
      .from(payments)
      .where(eq(payments.creemCheckoutId, checkoutId));
    assert.ok(snapshot);

    const redelivery = await send(
      `evt_${nanoid()}`,
      "checkout.completed",
      checkout(userId, checkoutId, orderId)
    );
    assert.equal(redelivery.status, 200);
    const [payment] = await db
      .select()
      .from(payments)
      .where(eq(payments.creemCheckoutId, checkoutId));
    assert.deepEqual(payment, snapshot);
  }
);

test(
  "a partially refunded pass keeps its refund when checkout.completed is redelivered",
  { skip: !shouldRun },
  async (t) => {
    const { userId, send } = await setup(t);
    const checkoutId = `chk_${nanoid()}`;
    const orderId = `${checkoutId}_order`;
    await send(`evt_${nanoid()}`, "checkout.completed", checkout(userId, checkoutId, orderId));
    await send(
      `evt_${nanoid()}`,
      "refund.created",
      refund(checkoutId, orderId, `rf_${nanoid()}`, 950, userId)
    );

    const [partiallyRefundedPayment] = await db
      .select()
      .from(payments)
      .where(eq(payments.creemCheckoutId, checkoutId));
    const balanceAfterRefund = await getBalance(userId);
    assert.equal(partiallyRefundedPayment?.status, "partially_refunded");
    assert.equal(partiallyRefundedPayment?.refundedAmountCents, 950);

    const redelivery = await send(
      `evt_${nanoid()}`,
      "checkout.completed",
      checkout(userId, checkoutId, orderId)
    );
    assert.equal(redelivery.status, 200);
    assert.equal(await getBalance(userId), balanceAfterRefund);
    const [redeliveredPayment] = await db
      .select()
      .from(payments)
      .where(eq(payments.creemCheckoutId, checkoutId));
    assert.equal(redeliveredPayment?.status, "partially_refunded");
    assert.equal(redeliveredPayment?.refundedAmountCents, 950);
  }
);

test(
  "refund before checkout is durable and applied after checkout",
  { skip: !shouldRun },
  async (t) => {
    const { userId, send } = await setup(t);
    const checkoutId = `chk_${nanoid()}`;
    const orderId = `${checkoutId}_order`;
    const refundId = `rf_${nanoid()}`;
    assert.equal(
      (
        await send(
          `evt_${nanoid()}`,
          "refund.created",
          refund(checkoutId, orderId, refundId, 1900, userId)
        )
      ).status,
      200
    );
    assert.equal(await getBalance(userId), 100);
    assert.equal(
      (await db.select().from(payments).where(eq(payments.creemCheckoutId, checkoutId)))[0]?.status,
      "refund_pending"
    );
    const [pendingPayment] = await db
      .select()
      .from(payments)
      .where(eq(payments.creemCheckoutId, checkoutId));
    assert.equal(
      (pendingPayment?.metadata as { pendingReversals?: { reversalId?: string }[] })
        ?.pendingReversals?.[0]?.reversalId,
      refundId
    );
    await send(`evt_${nanoid()}`, "checkout.completed", checkout(userId, checkoutId, orderId));
    assert.equal(await getBalance(userId), 100);
    const [refundedPayment] = await db
      .select()
      .from(payments)
      .where(eq(payments.creemCheckoutId, checkoutId));
    assert.equal(refundedPayment?.status, "refunded");
    assert.deepEqual(
      (refundedPayment?.metadata as { processedRefundIds?: string[] })?.processedRefundIds,
      [refundId]
    );
  }
);

test(
  "Creem credit packs create a payment row and refund their grant",
  { skip: !shouldRun },
  async (t) => {
    const { userId, send } = await setup(t);
    const checkoutId = `pack_${nanoid()}`;
    const metadata = { userId, planKey: "credits_500" };
    await send(
      `evt_${nanoid()}`,
      "checkout.completed",
      checkout(userId, checkoutId, `${checkoutId}_order`, metadata, 500)
    );
    assert.equal(await getBalance(userId), 600);
    assert.equal(
      (await db.select().from(payments).where(eq(payments.creemCheckoutId, checkoutId))).length,
      1
    );
    await send(
      `evt_${nanoid()}`,
      "checkout.completed",
      checkout(userId, checkoutId, `${checkoutId}_order`, metadata, 500)
    );
    assert.equal(await getBalance(userId), 600);
    await send(
      `evt_${nanoid()}`,
      "refund.created",
      refund(checkoutId, `${checkoutId}_order`, `rf_${nanoid()}`, 500)
    );
    assert.equal(await getBalance(userId), 100);
  }
);

test("invalid or missing Creem signature writes nothing", { skip: !shouldRun }, async (t) => {
  const { userId, eventIds } = await setup(t);
  const id = `evt_${nanoid()}`;
  eventIds.push(id);
  const body = JSON.stringify({
    id,
    eventType: "checkout.completed",
    object: checkout(userId, `chk_${nanoid()}`),
  });
  const bad = await handlePaymentWebhook(
    "creem",
    new Request("https://app.test/api/webhooks/creem", {
      method: "POST",
      body,
      headers: { "creem-signature": "bad" },
    })
  );
  assert.equal(bad.status, 400);
  assert.equal(
    (await db.select().from(webhookEvent).where(eq(webhookEvent.eventId, id))).length,
    0
  );
  assert.equal((await db.select().from(payments).where(eq(payments.userId, userId))).length, 0);
  assert.equal(await getBalance(userId), 100);
  const missingId = `evt_${nanoid()}`;
  eventIds.push(missingId);
  const missing = await handlePaymentWebhook(
    "creem",
    creemRequest(missingId, "checkout.completed", checkout(userId, `chk_${nanoid()}`), false)
  );
  assert.equal(missing.status, 400);
  assert.equal(
    (await db.select().from(webhookEvent).where(eq(webhookEvent.eventId, missingId))).length,
    0
  );
});

test("concurrent deliveries of one refund claw back once", { skip: !shouldRun }, async (t) => {
  const { userId, send } = await setup(t);
  const checkoutId = `chk_${nanoid()}`;
  const orderId = `${checkoutId}_order`;
  const refundId = `rf_${nanoid()}`;
  await send(`evt_${nanoid()}`, "checkout.completed", checkout(userId, checkoutId, orderId));
  const responses = await Promise.all(
    Array.from({ length: 6 }, () =>
      send(`evt_${nanoid()}`, "refund.created", refund(checkoutId, orderId, refundId, 1900, userId))
    )
  );
  assert.ok(responses.every((response) => response.status >= 200 && response.status < 300));
  assert.equal(await getBalance(userId), 100);
  assert.equal(
    (await db.select().from(payments).where(eq(payments.creemCheckoutId, checkoutId)))[0]?.status,
    "refunded"
  );
});

test(
  "concurrent fresh checkout and order-only refund converge to a refunded purchase",
  { skip: !shouldRun },
  async (t) => {
    const { userId, send } = await setup(t);
    const checkoutId = `chk_${nanoid()}`;
    const orderId = `${checkoutId}_order`;
    const [checkoutResponse, refundResponse] = await Promise.all([
      send(`evt_${nanoid()}`, "checkout.completed", checkout(userId, checkoutId, orderId)),
      send(`evt_${nanoid()}`, "refund.created", orderOnlyRefund(orderId, `rf_${nanoid()}`)),
    ]);
    assert.ok(
      [checkoutResponse, refundResponse].every(
        (response) => response.status >= 200 && response.status < 300
      )
    );
    assert.equal(await getBalance(userId), 100);
    assert.equal(
      (await db.select().from(subscription).where(eq(subscription.userId, userId)))[0]?.status,
      "canceled"
    );
    assert.equal(
      (await db.select().from(payments).where(eq(payments.creemCheckoutId, checkoutId)))[0]?.status,
      "refunded"
    );
  }
);

test(
  "sequential order-only refund stores order id and is applied after checkout",
  { skip: !shouldRun },
  async (t) => {
    const { userId, send } = await setup(t);
    const checkoutId = `chk_${nanoid()}`;
    const orderId = `${checkoutId}_order`;
    const refundId = `rf_${nanoid()}`;
    await send(`evt_${nanoid()}`, "refund.created", orderOnlyRefund(orderId, refundId));
    const [pending] = await db.select().from(payments).where(eq(payments.creemOrderId, orderId));
    assert.equal(pending?.creemCheckoutId, null);
    assert.equal(pending?.status, "refund_pending");
    await send(`evt_${nanoid()}`, "checkout.completed", checkout(userId, checkoutId, orderId));
    assert.equal(await getBalance(userId), 100);
    const rows = await db.select().from(payments).where(eq(payments.userId, userId));
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.creemCheckoutId, checkoutId);
    assert.equal(rows[0]?.creemOrderId, orderId);
    assert.equal(rows[0]?.status, "refunded");
  }
);

test(
  "checkout-id-only refund is applied to the checkout purchase",
  { skip: !shouldRun },
  async (t) => {
    const { userId, send } = await setup(t);
    const checkoutId = `chk_${nanoid()}`;
    await send(`evt_${nanoid()}`, "checkout.completed", checkout(userId, checkoutId));
    await send(
      `evt_${nanoid()}`,
      "refund.created",
      checkoutOnlyRefund(checkoutId, `rf_${nanoid()}`)
    );
    assert.equal(await getBalance(userId), 100);
    const [payment] = await db
      .select()
      .from(payments)
      .where(eq(payments.creemCheckoutId, checkoutId));
    assert.equal(payment?.status, "refunded");
    assert.equal(payment?.refundedAmountCents, 1900);
  }
);

test("expired Pro passes are canceled", { skip: !shouldRun }, async (t) => {
  const { userId, send } = await setup(t);
  const checkoutId = `chk_${nanoid()}`;
  await send(`evt_${nanoid()}`, "checkout.completed", checkout(userId, checkoutId));
  const [row] = await db.select().from(subscription).where(eq(subscription.userId, userId));
  assert.ok(row);
  await db
    .update(subscription)
    .set({ currentPeriodEnd: new Date(Date.now() - 1000) })
    .where(eq(subscription.id, row.id));
  assert.equal(await expireProPasses(), 1);
  assert.equal(
    (await db.select().from(subscription).where(eq(subscription.id, row.id)))[0]?.status,
    "canceled"
  );
});

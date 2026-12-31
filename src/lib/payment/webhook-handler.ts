import { and, eq, inArray, or, sql } from "drizzle-orm";
import { nanoid } from "nanoid";
import { NextResponse } from "next/server";
import { siteConfig } from "@/config/site.config";
import { db } from "@/db";
import { user } from "@/db/schema/auth";
import { creditTransaction } from "@/db/schema/credits";
import { payments } from "@/db/schema/payments";
import { webhookLog } from "@/db/schema/webhooks";
import { addCredits, revokeCredits } from "@/lib/ai/credits";
import { isInternalEmail } from "@/lib/analytics/internal";
import { recordAuditEvent } from "@/lib/audit";
import { createNotification } from "@/lib/notifications";
import { sendPurchaseSuccessEmail } from "@/mail";
import { findUserIdByCustomer, saveCustomerId } from "./customers";
import { PaymentConfigError } from "./http";
import { getPaymentProvider } from "./index";
import {
  grantProPass,
  type ProPassLike,
  proPassCreditExpiryDays,
  proPassCreditReference,
  resolveProPassFromMetadata,
  revokeProPass,
} from "./pro-pass";
import type { PaymentProviderName } from "./provider-names";
import { applyPendingReversals, processRefund } from "./refund-processor";
import { buildReversalReferenceId, calculateReversalCredits } from "./reversal";
import { syncSubscription, trackConversion } from "./sync-subscription";
import type { ProviderWebhookEvent } from "./types";
import {
  markWebhookEventFailed,
  markWebhookEventProcessed,
  startWebhookEvent,
} from "./webhook-events";
import { resolveCreditPackFromMetadata } from "./webhook-guards";

const MAX_LOGGED_PAYLOAD = 8000;

function paymentIdentifiers(purchase: NonNullable<ProviderWebhookEvent["purchase"]>) {
  return {
    checkoutId: purchase.checkoutId ?? purchase.paymentId,
    orderId: purchase.orderId ?? null,
    transactionId: purchase.transactionId ?? null,
  };
}

/** Upsert one Creem purchase row and fold any order/transaction-only pending rows into it. */
async function upsertCreemPayment(
  userId: string,
  buyerEmail: string,
  event: ProviderWebhookEvent,
  purchase: NonNullable<ProviderWebhookEvent["purchase"]>
): Promise<void> {
  const { checkoutId, orderId, transactionId } = paymentIdentifiers(purchase);
  if (!checkoutId && !orderId && !transactionId) return;
  await db.transaction(async (tx) => {
    const lockId = orderId ?? checkoutId ?? transactionId;
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`creem:${lockId}`}))`);
    const ids = [checkoutId, orderId, transactionId].filter(Boolean) as string[];
    const matches = await tx
      .select()
      .from(payments)
      .where(
        and(
          eq(payments.provider, "creem"),
          or(
            ...ids.flatMap((id) => [
              eq(payments.creemCheckoutId, id),
              eq(payments.creemOrderId, id),
              eq(payments.creemTransactionId, id),
            ])
          )
        )
      );
    const canonical =
      matches.find((row) => checkoutId && row.creemCheckoutId === checkoutId) ?? matches[0];
    const pending = matches.flatMap((row) => {
      const metadata =
        row.metadata && typeof row.metadata === "object"
          ? (row.metadata as Record<string, unknown>)
          : {};
      return Array.isArray(metadata.pendingReversals) ? metadata.pendingReversals : [];
    });
    const uniquePending = pending.filter(
      (item, index, all) =>
        item &&
        typeof item === "object" &&
        all.findIndex(
          (candidate) =>
            candidate &&
            typeof candidate === "object" &&
            (candidate as Record<string, unknown>).reversalId ===
              (item as Record<string, unknown>).reversalId
        ) === index
    );
    const baseMetadata =
      canonical?.metadata && typeof canonical.metadata === "object"
        ? (canonical.metadata as Record<string, unknown>)
        : {};
    const metadata = {
      ...baseMetadata,
      ...(event.metadata ?? {}),
      ...(uniquePending.length ? { pendingReversals: uniquePending } : {}),
    };
    const values = {
      userId,
      creemCheckoutId: canonical?.creemCheckoutId ?? checkoutId ?? null,
      creemOrderId: canonical?.creemOrderId ?? orderId,
      creemTransactionId: canonical?.creemTransactionId ?? transactionId,
      productId: purchase.productId ?? null,
      planKey: purchase.planKey ?? null,
      amountCents: event.amountCents ?? 0,
      currency: (event.currency ?? "USD").toUpperCase(),
      paymentMethod: purchase.paymentMethod ?? null,
      isInternal: isInternalEmail(buyerEmail),
      paidAt: new Date(),
      updatedAt: new Date(),
    };
    let canonicalId = canonical?.id;
    if (canonical) {
      if (canonical.status === "refund_pending") {
        await tx
          .update(payments)
          .set({
            ...values,
            status: "paid",
            metadata,
          })
          .where(eq(payments.id, canonical.id));
      } else {
        const identifierUpdates: {
          creemCheckoutId?: string;
          creemOrderId?: string;
          creemTransactionId?: string;
        } = {};
        if (canonical.creemCheckoutId === null && checkoutId) {
          identifierUpdates.creemCheckoutId = checkoutId;
        }
        if (canonical.creemOrderId === null && orderId) {
          identifierUpdates.creemOrderId = orderId;
        }
        if (canonical.creemTransactionId === null && transactionId) {
          identifierUpdates.creemTransactionId = transactionId;
        }
        if (Object.keys(identifierUpdates).length) {
          await tx.update(payments).set(identifierUpdates).where(eq(payments.id, canonical.id));
        }
      }
    } else {
      canonicalId = nanoid();
      await tx.insert(payments).values({
        id: canonicalId,
        provider: "creem",
        ...values,
        status: "paid",
        metadata: event.metadata ?? null,
      });
    }
    const duplicateIds = matches
      .filter((row) => row.id !== canonicalId && row.status === "refund_pending")
      .map((row) => row.id);
    if (duplicateIds.length) await tx.delete(payments).where(inArray(payments.id, duplicateIds));
  });
}

/**
 * Receive a webhook from any gateway: verify, deduplicate, apply, log.
 */
export async function handlePaymentWebhook(
  provider: PaymentProviderName,
  request: Request
): Promise<NextResponse> {
  const body = await request.text();

  let event: ProviderWebhookEvent;
  try {
    event = getPaymentProvider(provider).parseWebhookEvent(body, request.headers);
  } catch (error) {
    console.error(`[${provider} webhook] Rejected:`, error);
    return error instanceof PaymentConfigError
      ? NextResponse.json({ error: "Webhook is not configured" }, { status: 500 })
      : NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  const started = await startWebhookEvent(provider, event.id, event.type);
  if (started.state === "in_progress") {
    // Not a success: if the other attempt crashes, the gateway has to deliver this again.
    return NextResponse.json({ error: "Event is already being processed" }, { status: 409 });
  }
  if (started.state === "done") {
    await writeLog(provider, event, body, "skipped");
    return NextResponse.json({ received: true, duplicate: true });
  }

  try {
    const handled = await applyEvent(provider, event);
    await markWebhookEventProcessed(started.id);
    await writeLog(provider, event, body, handled ? "success" : "skipped");
    return NextResponse.json({ received: true });
  } catch (error) {
    console.error(`[${provider} webhook] Failed to process ${event.type}:`, error);
    await markWebhookEventFailed(started.id, error);
    await writeLog(provider, event, body, "failed", error);
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}

async function applyEvent(
  provider: PaymentProviderName,
  event: ProviderWebhookEvent
): Promise<boolean> {
  let handled = false;
  if (event.purchase) {
    handled = await fulfillPurchase(provider, event, event.purchase);
  }
  if (event.subscriptionId) {
    const result = await syncSubscription(provider, event.subscriptionId, {
      periodPaid: event.periodPaid,
      metadata: event.metadata,
      amountCents: event.amountCents,
      currency: event.currency,
    });
    handled = result === "synced" || handled;
  }
  if (event.reversal) {
    handled = (await handleReversal(provider, event, event.reversal)) || handled;
  }
  return handled;
}

async function handleReversal(
  provider: PaymentProviderName,
  event: ProviderWebhookEvent,
  reversal: NonNullable<ProviderWebhookEvent["reversal"]>
): Promise<boolean> {
  if (reversal.kind === "refund" && provider === "creem") {
    await processRefund(provider, event, reversal);
    return true;
  }
  let userId = event.metadata?.userId;
  let grantedCredits =
    resolveCreditPackFromMetadata(event.metadata, siteConfig)?.credits ??
    resolveProPassFromMetadata(event.metadata, siteConfig)?.credits ??
    0;
  const reversalIds = Array.from(
    new Set(
      [reversal.checkoutId, reversal.orderId, reversal.transactionId, reversal.paymentId].filter(
        Boolean
      ) as string[]
    )
  );
  const [payment] = reversalIds.length
    ? await db
        .select({
          checkoutId: payments.creemCheckoutId,
          orderId: payments.creemOrderId,
          transactionId: payments.creemTransactionId,
        })
        .from(payments)
        .where(
          and(
            eq(payments.provider, provider),
            or(
              ...reversalIds.flatMap((id) => [
                eq(payments.creemCheckoutId, id),
                eq(payments.creemOrderId, id),
                eq(payments.creemTransactionId, id),
              ])
            )
          )
        )
        .limit(1)
    : [];
  const creditIds = Array.from(
    new Set(
      [...reversalIds, payment?.checkoutId, payment?.orderId, payment?.transactionId].filter(
        Boolean
      ) as string[]
    )
  );
  for (const id of creditIds) await revokeProPass(provider, id);
  if ((!userId || !grantedCredits) && creditIds.length) {
    const [tx] = await db
      .select({ userId: creditTransaction.userId, amount: creditTransaction.amount })
      .from(creditTransaction)
      .where(
        or(
          ...creditIds.map((id) =>
            eq(creditTransaction.referenceId, `${provider}:checkout:${id}:credits`)
          )
        )
      )
      .limit(1);
    if (tx) {
      userId = userId ?? tx.userId;
      grantedCredits = grantedCredits || tx.amount;
    }
  }
  if (userId && grantedCredits > 0)
    await revokeCredits(
      userId,
      calculateReversalCredits(grantedCredits, reversal),
      `${reversal.kind} processed`,
      { referenceId: buildReversalReferenceId(provider, reversal), type: "refund" }
    );
  return true;
}

/**
 * Activate or extend a one-time Pro pass and grant its credits.
 * Safe to repeat: the pass row is keyed by checkout, and the credit grant by payment.
 */
async function fulfillProPass(
  provider: PaymentProviderName,
  event: ProviderWebhookEvent,
  purchase: NonNullable<ProviderWebhookEvent["purchase"]>,
  pass: ProPassLike
): Promise<boolean> {
  let userId = event.metadata?.userId;
  if (userId) {
    const [row] = await db.select({ id: user.id }).from(user).where(eq(user.id, userId));
    if (!row) userId = undefined;
  }
  if (!userId && event.customerId) {
    userId = (await findUserIdByCustomer(provider, event.customerId)) ?? undefined;
  }
  if (!userId) return false;

  const [buyer] = await db.select().from(user).where(eq(user.id, userId));
  if (!buyer) return false;

  if (event.customerId) await saveCustomerId(provider, userId, event.customerId);

  if (provider === "creem") {
    await upsertCreemPayment(userId, buyer.email, event, purchase);
  }

  const { created, period } = await grantProPass({
    provider,
    paymentId: purchase.paymentId,
    userId,
    interval: pass.interval,
    organizationId: event.metadata?.organizationId ?? null,
  });

  const added = await addCredits(
    userId,
    pass.credits,
    "subscription_grant",
    `Pro pass credits: ${pass.days} days`,
    {
      expiryDays: proPassCreditExpiryDays(pass.interval),
      referenceId: proPassCreditReference(provider, purchase.paymentId),
    }
  );
  await applyPendingReversals(provider, [
    purchase.checkoutId ?? purchase.paymentId,
    purchase.orderId ?? "",
    purchase.transactionId ?? "",
  ]);
  if (!created && !added) return true;

  if (added) {
    await trackConversion(userId, {
      listPriceCents: Math.round(pass.price * 100),
      paidCents: event.amountCents,
      currency: event.currency,
    });
  }

  recordAuditEvent({
    action: "billing.pro_pass_purchased",
    actorId: userId,
    targetType: "payment",
    targetId: purchase.paymentId,
    metadata: {
      provider,
      interval: pass.interval,
      days: pass.days,
      credits: pass.credits,
      periodStart: period.start.toISOString(),
      periodEnd: period.end.toISOString(),
      amountCents: event.amountCents,
    },
  });

  if (!created) return true;

  const amount = formatAmount(event.amountCents, event.currency);
  await sendPurchaseSuccessEmail(
    buyer.email,
    buyer.name || "there",
    `Pro Pass (${pass.days} days)`,
    pass.credits,
    amount,
    "one-time"
  );
  await createNotification(
    userId,
    "payment_success",
    "Purchase successful",
    `Your Pro pass is active until ${period.end.toISOString().slice(0, 10)}. ${pass.credits} credits have been added to your account.`,
    { credits: pass.credits, amount }
  );
  return true;
}

/** Grant the credits of a one-time pack. Safe to repeat: the grant is keyed by payment. */
async function fulfillPurchase(
  provider: PaymentProviderName,
  event: ProviderWebhookEvent,
  purchase: NonNullable<ProviderWebhookEvent["purchase"]>
): Promise<boolean> {
  const pass = resolveProPassFromMetadata(event.metadata, siteConfig);
  if (pass) return fulfillProPass(provider, event, purchase, pass);

  const pack = resolveCreditPackFromMetadata(event.metadata, siteConfig);
  const userId = event.metadata?.userId;
  if (!pack || !userId) return false;

  const [buyer] = await db.select().from(user).where(eq(user.id, userId));
  if (!buyer) return false;

  if (event.customerId) await saveCustomerId(provider, userId, event.customerId);

  if (provider === "creem") {
    await upsertCreemPayment(userId, buyer.email, event, purchase);
  }

  const added = await addCredits(
    userId,
    pack.credits,
    "purchase",
    `Purchased ${pack.credits} credits`,
    {
      expiryDays: pack.expiryDays,
      referenceId: `${provider}:checkout:${purchase.paymentId}:credits`,
    }
  );
  await applyPendingReversals(provider, [
    purchase.checkoutId ?? purchase.paymentId,
    purchase.orderId ?? "",
    purchase.transactionId ?? "",
  ]);
  if (!added) return true;

  await trackConversion(userId, {
    listPriceCents: Math.round(pack.price * 100),
    paidCents: event.amountCents,
    currency: event.currency,
  });

  recordAuditEvent({
    action: "billing.credits_purchased",
    actorId: userId,
    targetType: "payment",
    targetId: purchase.paymentId,
    metadata: { provider, credits: pack.credits, amountCents: event.amountCents },
  });

  const amount = formatAmount(event.amountCents, event.currency);
  await sendPurchaseSuccessEmail(
    buyer.email,
    buyer.name || "there",
    `${pack.credits} Credits Pack`,
    pack.credits,
    amount,
    "one-time"
  );
  await createNotification(
    userId,
    "payment_success",
    "Purchase successful",
    `${pack.credits} credits have been added to your account.`,
    { credits: pack.credits, amount }
  );
  return true;
}

function formatAmount(amountCents?: number | null, currency?: string | null): string {
  if (amountCents === null || amountCents === undefined) return "";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: (currency ?? "usd").toUpperCase(),
  }).format(amountCents / 100);
}

async function writeLog(
  provider: PaymentProviderName,
  event: ProviderWebhookEvent,
  body: string,
  status: "success" | "failed" | "skipped",
  error?: unknown
): Promise<void> {
  try {
    await db.insert(webhookLog).values({
      id: nanoid(),
      provider,
      eventType: event.type,
      eventId: event.id,
      status,
      payload: body.length > MAX_LOGGED_PAYLOAD ? `${body.slice(0, MAX_LOGGED_PAYLOAD)}...` : body,
      error: error === undefined ? null : error instanceof Error ? error.message : String(error),
    });
  } catch (logError) {
    console.error(`[${provider} webhook] Failed to write log:`, logError);
  }
}

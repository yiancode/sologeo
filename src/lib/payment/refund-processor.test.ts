import assert from "node:assert/strict";
import { test } from "node:test";
import { planBatchScopedDeduction } from "@/lib/ai/credit-batch-planner";
import {
  processRefundCore,
  type RefundCorePayment,
  type RefundCoreStore,
} from "./refund-processor";
import type { ProviderWebhookEvent } from "./types";

function fixtureStore(
  payment: RefundCorePayment,
  batches: { id: string; remaining: number; referenceId: string }[]
) {
  const state = {
    payment: structuredClone(payment),
    batches: structuredClone(batches),
    transactions: new Set<string>(),
    canceledSubscriptionIds: [] as string[],
  };
  const store: RefundCoreStore = {
    async findPayment(_provider, ids) {
      return ids.some((id) =>
        [
          "chk_1",
          "ord_1",
          "tran_1",
          state.payment.creemCheckoutId,
          state.payment.creemOrderId,
          state.payment.creemTransactionId,
        ].includes(id)
      )
        ? state.payment
        : undefined;
    },
    async hasReference(referenceId) {
      return state.transactions.has(referenceId);
    },
    async findGrantBatches(_provider, ids) {
      return state.batches
        .filter((batch) => ids.includes(batch.referenceId))
        .map((batch) => ({ batchId: batch.id, amount: batch.remaining }));
    },
    async deduct(userId, amount, referenceId, batchIds) {
      assert.equal(userId, "user_1");
      if (state.transactions.has(referenceId)) return { deducted: 0, alreadyProcessed: true };
      const plan = planBatchScopedDeduction(
        state.batches.filter((batch) => batchIds.includes(batch.id)),
        amount
      );
      for (const item of plan) {
        const batch = state.batches.find((candidate) => candidate.id === item.batchId);
        if (!batch) throw new Error("batch missing");
        batch.remaining -= item.amount;
      }
      state.transactions.add(referenceId);
      return {
        deducted: plan.reduce((sum, item) => sum + item.amount, 0),
        alreadyProcessed: false,
      };
    },
    async updatePayment(_payment, update) {
      state.payment = { ...state.payment, ...update };
    },
    async cancelSubscription(providerIds) {
      state.canceledSubscriptionIds.push(...providerIds);
    },
  };
  return { store, state };
}

const event: ProviderWebhookEvent = { id: "evt_1", type: "refund.created" };
const reversal = (
  id: string,
  ids: Partial<NonNullable<ProviderWebhookEvent["reversal"]>> = {}
): NonNullable<ProviderWebhookEvent["reversal"]> => ({
  kind: "refund",
  reversalId: id,
  amountCents: 2000,
  totalPaidCents: 2000,
  ...ids,
});

test("refund deduction is scoped to purchase batches", async () => {
  const { store, state } = fixtureStore(
    { id: "pay_1", userId: "user_1", amountCents: 2000, refundedAmountCents: 0, metadata: {} },
    [
      { id: "gift", remaining: 100, referenceId: "gift_ref" },
      { id: "purchase", remaining: 1500, referenceId: "ord_1" },
    ]
  );
  const result = await processRefundCore(
    "creem",
    event,
    reversal("ref_1", { orderId: "ord_1" }),
    store
  );
  assert.equal(result.deducted, 1500);
  assert.deepEqual(
    state.batches.map((b) => b.remaining),
    [100, 0]
  );
});

test("duplicate refund delivery is strictly idempotent", async () => {
  const { store, state } = fixtureStore(
    { id: "pay_1", userId: "user_1", amountCents: 2000, refundedAmountCents: 0, metadata: {} },
    [{ id: "purchase", remaining: 2000, referenceId: "ord_1" }]
  );
  const first = await processRefundCore(
    "creem",
    event,
    reversal("ref_2", { orderId: "ord_1" }),
    store
  );
  const second = await processRefundCore(
    "creem",
    event,
    reversal("ref_2", { orderId: "ord_1" }),
    store
  );
  assert.equal(first.deducted, 2000);
  assert.deepEqual(second, { deducted: 0, alreadyProcessed: true });
  assert.equal(state.payment.refundedAmountCents, 2000);
});

test("order_id and transaction_id identify refunds without checkout", async () => {
  for (const ids of [{ orderId: "ord_1" }, { transactionId: "tran_1" }]) {
    const referenceId = ids.orderId ?? ids.transactionId;
    if (!referenceId) throw new Error("reference id missing");
    const { store, state } = fixtureStore(
      { id: "pay_1", userId: "user_1", amountCents: 100, refundedAmountCents: 0, metadata: {} },
      [{ id: "purchase", remaining: 100, referenceId }]
    );
    const result = await processRefundCore(
      "creem",
      event,
      reversal(`ref_${Object.keys(ids)[0]}`, ids),
      store
    );
    assert.equal(result.deducted, 100);
    assert.equal(state.payment.refundedAmountCents, 100);
  }
});

test("order-only refund uses payment checkout id and revokes its Pro Pass", async () => {
  const checkoutId = "ch_3s1Yhh4uTHj4bKWFGDSFQF";
  const { store, state } = fixtureStore(
    {
      id: "pay_1",
      userId: "user_1",
      amountCents: 100,
      refundedAmountCents: 0,
      metadata: {},
      creemCheckoutId: checkoutId,
      creemOrderId: "ord_73hIA7QK8NDYYkQxZtMs3o",
    },
    [{ id: "purchase", remaining: 100, referenceId: checkoutId }]
  );
  const result = await processRefundCore(
    "creem",
    event,
    reversal("ref_checkout_lookup", { orderId: "ord_73hIA7QK8NDYYkQxZtMs3o" }),
    store
  );
  assert.equal(result.deducted, 100);
  assert.ok(state.canceledSubscriptionIds.includes(`onetime-pass:creem:${checkoutId}`));
});

test("unmatched refund fails explicitly", async () => {
  const { store } = fixtureStore(
    { id: "pay_1", userId: "user_1", amountCents: 100, refundedAmountCents: 0, metadata: {} },
    []
  );
  await assert.rejects(
    () => processRefundCore("creem", event, reversal("ref_missing", { orderId: "unknown" }), store),
    /No matching purchase/
  );
});

import { and, eq, or } from "drizzle-orm";
import { nanoid } from "nanoid";
import { db } from "@/db";
import { auditLog } from "@/db/schema/audit";
import { creditTransaction } from "@/db/schema/credits";
import { payments } from "@/db/schema/payments";
import { subscription } from "@/db/schema/subscriptions";
import { deductCreditsFromBatch } from "@/lib/ai/credits";
import { proPassProviderId } from "./pro-pass";
import { buildReversalReferenceId, calculateReversalCredits } from "./reversal";
import type { ProviderWebhookEvent } from "./types";

export interface RefundCorePayment {
  id: string;
  userId: string | null;
  amountCents: number;
  refundedAmountCents: number;
  metadata: unknown;
  creemCheckoutId?: string | null;
  creemOrderId?: string | null;
  creemTransactionId?: string | null;
}

export interface RefundCoreStore {
  findPayment(provider: string, ids: string[]): Promise<RefundCorePayment | undefined>;
  hasReference(referenceId: string): Promise<boolean>;
  deduct(
    userId: string,
    amount: number,
    referenceId: string,
    batchIds: string[]
  ): Promise<{ deducted: number; alreadyProcessed: boolean }>;
  findGrantBatches(
    provider: string,
    ids: string[]
  ): Promise<{ batchId: string | null; amount: number }[]>;
  updatePayment(
    payment: RefundCorePayment,
    update: { refundedAmountCents: number; status: string; metadata: Record<string, unknown> }
  ): Promise<void>;
  cancelSubscription?(providerIds: string[]): Promise<void>;
}

/** Pure refund orchestration with an injected store, used by production and unit tests. */
export async function processRefundCore(
  provider: string,
  _event: ProviderWebhookEvent,
  reversal: NonNullable<ProviderWebhookEvent["reversal"]>,
  store: RefundCoreStore
) {
  const ids = [
    reversal.checkoutId,
    reversal.orderId,
    reversal.transactionId,
    reversal.paymentId,
  ].filter(Boolean) as string[];
  const payment = await store.findPayment(provider, ids);
  if (!payment) throw new Error(`No matching purchase for refund ${reversal.reversalId}`);
  const lookupIds = Array.from(
    new Set(
      [ids, payment.creemCheckoutId, payment.creemOrderId, payment.creemTransactionId]
        .flat()
        .filter(Boolean) as string[]
    )
  );
  const referenceId = buildReversalReferenceId(provider, reversal);
  if (await store.hasReference(referenceId)) return { deducted: 0, alreadyProcessed: true };
  const metadata =
    payment.metadata && typeof payment.metadata === "object"
      ? (payment.metadata as Record<string, unknown>)
      : {};
  const processed = Array.isArray(metadata.processedRefundIds) ? metadata.processedRefundIds : [];
  if (processed.includes(reversal.reversalId)) return { deducted: 0, alreadyProcessed: true };
  if (!payment.userId) throw new Error(`No user found for refund ${reversal.reversalId}`);
  const grants = await store.findGrantBatches(provider, lookupIds);
  const granted = grants.reduce((sum, row) => sum + Math.max(0, row.amount), 0);
  const result = await store.deduct(
    payment.userId,
    calculateReversalCredits(granted, reversal),
    referenceId,
    grants.flatMap((row) => (row.batchId ? [row.batchId] : []))
  );
  if (store.cancelSubscription) {
    await store.cancelSubscription(
      [
        _event.subscriptionId,
        ...lookupIds.map((id) =>
          proPassProviderId(provider as Parameters<typeof proPassProviderId>[0], id)
        ),
      ].filter(Boolean) as string[]
    );
  }
  const refundedAmountCents = Math.min(
    payment.amountCents,
    payment.refundedAmountCents + Math.max(0, reversal.amountCents ?? 0)
  );
  await store.updatePayment(payment, {
    refundedAmountCents,
    status: refundedAmountCents >= payment.amountCents ? "refunded" : "partially_refunded",
    metadata: { ...metadata, processedRefundIds: [...processed, reversal.reversalId] },
  });
  return result;
}

export async function processRefund(
  provider: string,
  event: ProviderWebhookEvent,
  reversal: NonNullable<ProviderWebhookEvent["reversal"]>
) {
  const ids = [
    reversal.checkoutId,
    reversal.orderId,
    reversal.transactionId,
    reversal.paymentId,
  ].filter(Boolean) as string[];
  const [payment] = ids.length
    ? await db
        .select()
        .from(payments)
        .where(
          and(
            eq(payments.provider, provider),
            or(
              ...ids.flatMap((id) => [
                eq(payments.creemCheckoutId, id),
                eq(payments.creemOrderId, id),
                eq(payments.creemTransactionId, id),
              ])
            )
          )
        )
        .limit(1)
    : [];
  const referenceId = buildReversalReferenceId(provider, reversal);
  if (!payment) throw new Error(`No matching purchase for refund ${reversal.reversalId}`);
  const lookupIds = Array.from(
    new Set(
      [ids, payment.creemCheckoutId, payment.creemOrderId, payment.creemTransactionId]
        .flat()
        .filter(Boolean) as string[]
    )
  );
  return db.transaction(async (tx) => {
    const [processedTransaction] = await tx
      .select({ id: creditTransaction.id })
      .from(creditTransaction)
      .where(eq(creditTransaction.referenceId, referenceId))
      .limit(1);
    if (processedTransaction) return { deducted: 0, alreadyProcessed: true };
    const metadata = (
      payment.metadata && typeof payment.metadata === "object" ? payment.metadata : {}
    ) as Record<string, unknown>;
    const processed = Array.isArray(metadata.processedRefundIds) ? metadata.processedRefundIds : [];
    if (processed.includes(reversal.reversalId)) return { deducted: 0, alreadyProcessed: true };
    const grants = await tx
      .select({ batchId: creditTransaction.batchId, amount: creditTransaction.amount })
      .from(creditTransaction)
      .where(
        or(
          ...lookupIds.map((id) =>
            eq(creditTransaction.referenceId, `${provider}:checkout:${id}:credits`)
          )
        )
      );
    if (!payment.userId) throw new Error(`No user found for refund ${reversal.reversalId}`);
    const granted = grants.reduce((sum, row) => sum + Math.max(0, row.amount), 0);
    const result = await deductCreditsFromBatch(
      payment.userId,
      calculateReversalCredits(granted, reversal),
      referenceId,
      "Refund processed",
      grants.flatMap((row) => (row.batchId ? [row.batchId] : [])),
      tx
    );
    const subscriptionIds = [
      event.subscriptionId,
      ...lookupIds.map((id) =>
        proPassProviderId(provider as Parameters<typeof proPassProviderId>[0], id)
      ),
    ].filter(Boolean) as string[];
    if (subscriptionIds.length)
      await tx
        .update(subscription)
        .set({ status: "canceled", canceledAt: new Date(), updatedAt: new Date() })
        .where(or(...subscriptionIds.map((id) => eq(subscription.providerId, id))));
    const nextRefunded = Math.min(
      payment.amountCents,
      payment.refundedAmountCents + Math.max(0, reversal.amountCents ?? 0)
    );
    await tx
      .update(payments)
      .set({
        refundedAmountCents: nextRefunded,
        status: nextRefunded >= payment.amountCents ? "refunded" : "partially_refunded",
        refundedAt: new Date(),
        metadata: { ...metadata, processedRefundIds: [...processed, reversal.reversalId] },
        updatedAt: new Date(),
      })
      .where(eq(payments.id, payment.id));
    await tx.insert(auditLog).values({
      id: nanoid(),
      action: "billing.refund_processed",
      targetType: "payment",
      targetId: payment.id,
      metadata: { provider, reversalId: reversal.reversalId, creditsRevoked: result.deducted },
    });
    return result;
  });
}

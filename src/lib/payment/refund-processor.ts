import { and, eq, or, sql } from "drizzle-orm";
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

export interface PendingReversal {
  kind: "refund" | "dispute";
  reversalId: string;
  paymentId?: string;
  transactionId?: string;
  orderId?: string;
  checkoutId?: string;
  amountCents?: number | null;
  totalPaidCents?: number | null;
  currency?: string | null;
  reason?: string | null;
}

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

async function persistPendingReversal(
  provider: string,
  reversal: NonNullable<ProviderWebhookEvent["reversal"]>,
  userId?: string
): Promise<"pending" | "paid"> {
  // Creem's legacy paymentId is the order id when the refund payload has no checkout.
  // Keep it in the order column so a later checkout.completed can reconcile the row.
  const checkoutId = reversal.checkoutId ?? null;
  const orderId = reversal.orderId ?? (checkoutId ? null : (reversal.paymentId ?? null));
  const transactionId = reversal.transactionId ?? null;
  if (!checkoutId && !orderId && !transactionId) {
    throw new Error(`Refund ${reversal.reversalId} has no purchase identifier`);
  }
  const ids = [checkoutId, orderId, transactionId].filter(Boolean) as string[];
  return db.transaction(async (tx) => {
    const lockId = orderId ?? checkoutId ?? transactionId;
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`${provider}:${lockId}`}))`);
    await tx
      .insert(payments)
      .values({
        id: nanoid(),
        userId: userId ?? null,
        provider,
        creemCheckoutId: checkoutId,
        creemOrderId: orderId,
        creemTransactionId: transactionId,
        amountCents: reversal.totalPaidCents ?? reversal.amountCents ?? 0,
        currency: (reversal.currency ?? "USD").toUpperCase(),
        status: "refund_pending",
        metadata: { pendingReversals: [reversal] },
        updatedAt: new Date(),
      })
      .onConflictDoNothing();
    const [existing] = await tx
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
      .limit(1);
    if (!existing) return "pending";
    const current =
      existing.metadata && typeof existing.metadata === "object"
        ? (existing.metadata as Record<string, unknown>)
        : {};
    const pending = Array.isArray(current.pendingReversals) ? current.pendingReversals : [];
    if (
      !pending.some(
        (item) =>
          item &&
          typeof item === "object" &&
          (item as Record<string, unknown>).reversalId === reversal.reversalId
      )
    ) {
      await tx
        .update(payments)
        .set({
          metadata: { ...current, pendingReversals: [...pending, reversal] },
          updatedAt: new Date(),
        })
        .where(eq(payments.id, existing.id));
    }
    return existing.status === "paid" ? "paid" : "pending";
  });
}

export async function applyPendingReversals(
  provider: string,
  identifiers: string[]
): Promise<void> {
  const ids = Array.from(new Set(identifiers.filter(Boolean)));
  if (!ids.length) return;
  const matchedPayments = await db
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
    );
  const pending = matchedPayments.flatMap((payment) => {
    const metadata =
      payment.metadata && typeof payment.metadata === "object"
        ? (payment.metadata as Record<string, unknown>)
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
  for (const item of uniquePending) {
    if (
      item &&
      typeof item === "object" &&
      typeof (item as Record<string, unknown>).reversalId === "string"
    ) {
      await processRefund(
        provider,
        {
          id: `pending:${(item as Record<string, unknown>).reversalId}`,
          type: "refund",
          reversal: item as PendingReversal,
        },
        item as PendingReversal
      );
    }
  }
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
  let [payment] = ids.length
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
  if (!payment) {
    const state = await persistPendingReversal(provider, reversal, event.metadata?.userId);
    if (state === "pending") return { deducted: 0, pending: true };
    [payment] = await db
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
      .limit(1);
  }
  if (!payment) return { deducted: 0, pending: true };
  const lookupIds = Array.from(
    new Set(
      [ids, payment.creemCheckoutId, payment.creemOrderId, payment.creemTransactionId]
        .flat()
        .filter(Boolean) as string[]
    )
  );
  if (payment.status === "refund_pending") {
    const hasGrant = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${payment.id}))`);
      const [currentPayment] = await tx
        .select()
        .from(payments)
        .where(eq(payments.id, payment.id))
        .limit(1);
      const current =
        currentPayment?.metadata && typeof currentPayment.metadata === "object"
          ? (currentPayment.metadata as Record<string, unknown>)
          : {};
      const pending = Array.isArray(current.pendingReversals) ? current.pendingReversals : [];
      const grants = await tx
        .select({ batchId: creditTransaction.batchId })
        .from(creditTransaction)
        .where(
          or(
            ...lookupIds.map((id) =>
              eq(creditTransaction.referenceId, `${provider}:checkout:${id}:credits`)
            )
          )
        );
      if (grants.length > 0) return true;
      if (
        !pending.some(
          (item) =>
            item &&
            typeof item === "object" &&
            (item as Record<string, unknown>).reversalId === reversal.reversalId
        )
      ) {
        await tx
          .update(payments)
          .set({
            metadata: { ...current, pendingReversals: [...pending, reversal] },
            updatedAt: new Date(),
          })
          .where(eq(payments.id, payment.id));
      }
      return false;
    });
    if (!hasGrant) return { deducted: 0, pending: true };
  }
  return db.transaction(async (tx) => {
    const lockId =
      payment.creemOrderId ?? payment.creemCheckoutId ?? payment.creemTransactionId ?? ids[0];
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`${provider}:${lockId}`}))`);
    const [currentPayment] = await tx
      .select()
      .from(payments)
      .where(eq(payments.id, payment.id))
      .limit(1);
    if (!currentPayment) return { deducted: 0, pending: true };
    payment = currentPayment;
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
    if (grants.length === 0) {
      const currentMetadata =
        payment.metadata && typeof payment.metadata === "object"
          ? (payment.metadata as Record<string, unknown>)
          : {};
      const pending = Array.isArray(currentMetadata.pendingReversals)
        ? currentMetadata.pendingReversals
        : [];
      if (
        !pending.some(
          (item) =>
            item &&
            typeof item === "object" &&
            (item as Record<string, unknown>).reversalId === reversal.reversalId
        )
      ) {
        await tx
          .update(payments)
          .set({
            status: "refund_pending",
            metadata: { ...currentMetadata, pendingReversals: [...pending, reversal] },
            updatedAt: new Date(),
          })
          .where(eq(payments.id, payment.id));
      }
      return { deducted: 0, pending: true };
    }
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
    const { pendingReversals: _pendingReversals, ...metadataWithoutPending } = metadata;
    const remainingPending = Array.isArray(metadata.pendingReversals)
      ? metadata.pendingReversals.filter(
          (item) =>
            !item ||
            typeof item !== "object" ||
            (item as Record<string, unknown>).reversalId !== reversal.reversalId
        )
      : [];
    await tx
      .update(payments)
      .set({
        refundedAmountCents: nextRefunded,
        status: nextRefunded >= payment.amountCents ? "refunded" : "partially_refunded",
        refundedAt: new Date(),
        metadata: {
          ...metadataWithoutPending,
          processedRefundIds: [...processed, reversal.reversalId],
          ...(remainingPending.length ? { pendingReversals: remainingPending } : {}),
        },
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

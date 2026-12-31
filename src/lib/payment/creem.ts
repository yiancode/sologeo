import {
  checkoutMetadata,
  normalizeMetadata,
  PaymentConfigError,
  parseDate,
  paymentRequest,
  requirePaymentEnv,
} from "./http";
import { verifyHexHmac } from "./signatures";
import type {
  CheckoutParams,
  OneTimeParams,
  PaymentProvider,
  PortalParams,
  ProviderSubscription,
  ProviderWebhookEvent,
  SubscriptionStatus,
} from "./types";

export function getCreemApiMode(apiKey: string): "test" | "live" {
  return apiKey.startsWith("creem_test_") ? "test" : "live";
}
export function validateCreemConfig(apiKey: string, env: NodeJS.ProcessEnv = process.env): void {
  if (!apiKey || /your_creem|placeholder/i.test(apiKey))
    throw new PaymentConfigError("Invalid CREEM_API_KEY");
  if (
    env.NODE_ENV === "production" &&
    getCreemApiMode(apiKey) === "test" &&
    env.CREEM_ALLOW_TEST_MODE !== "true"
  )
    throw new PaymentConfigError(
      "Creem test API key is being used in production. Switch to a live key or set CREEM_ALLOW_TEST_MODE=true."
    );
}

type Reference = string | { id: string } | null | undefined;

interface CreemSubscription {
  id: string;
  product?: string | { id: string; billing_period?: string } | null;
  customer?: Reference;
  status: string;
  current_period_start_date?: string | null;
  current_period_end_date?: string | null;
  canceled_at?: string | null;
  last_transaction?: { amount_paid?: number; currency?: string } | null;
  metadata?: unknown;
}

interface CreemCheckout {
  id: string;
  order?: { id: string; type?: string; status?: string; amount_paid?: number; currency?: string };
  customer?: Reference;
  subscription?: Reference;
  metadata?: unknown;
  product?: Reference;
  payment_method?: string;
  amount?: number;
  currency?: string;
}
interface CreemRefund {
  id: string;
  status: string;
  refund_amount: number;
  refund_currency: string;
  reason?: string | null;
  transaction?: {
    id: string;
    amount_paid?: number;
    currency?: string;
    subscription?: Reference;
    customer?: Reference;
    order?: Reference;
  };
  subscription?: Reference & { metadata?: unknown };
  checkout?: Reference & { metadata?: unknown };
  order?: { id: string; amount_paid?: number; currency?: string } | string;
  customer?: Reference;
}
interface CreemDispute {
  id: string;
  amount: number;
  currency: string;
  transaction?: {
    id: string;
    amount_paid?: number;
    currency?: string;
    subscription?: Reference;
    customer?: Reference;
    order?: Reference;
  };
  subscription?: Reference & { metadata?: unknown };
  checkout?: Reference & { metadata?: unknown };
  order?: { id: string; amount_paid?: number; currency?: string } | string;
  customer?: Reference;
}

const STATUS: Record<string, SubscriptionStatus> = {
  active: "active",
  trialing: "trialing",
  scheduled_cancel: "active",
  canceled: "canceled",
  past_due: "past_due",
  unpaid: "past_due",
  paused: "past_due",
  expired: "past_due", // period ended without payment; Creem keeps retrying until it cancels
};

function idOf(value: Reference): string | null {
  return typeof value === "string" ? value : (value?.id ?? null);
}
function fieldId(obj: unknown, key: string): string | undefined {
  if (!obj || typeof obj !== "object") return undefined;
  const v = (obj as Record<string, unknown>)[key];
  if (typeof v === "string") return v;
  if (typeof v === "object" && v !== null) {
    const id = (v as Record<string, unknown>).id;
    return typeof id === "string" ? id : undefined;
  }
  return undefined;
}

/**
 * Creem — merchant of record (https://docs.creem.io).
 */
export class CreemProvider implements PaymentProvider {
  name = "creem" as const;

  private request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const apiKey = requirePaymentEnv("CREEM_API_KEY");
    validateCreemConfig(apiKey);
    const host = apiKey.startsWith("creem_test_") ? "test-api.creem.io" : "api.creem.io";
    return paymentRequest<T>(`https://${host}/v1${path}`, {
      method,
      headers: { "x-api-key": apiKey },
      body,
    });
  }

  private async checkout(params: CheckoutParams | OneTimeParams): Promise<{ url: string }> {
    const result = await this.request<{ checkout_url?: string }>("POST", "/checkouts", {
      product_id: params.priceId,
      success_url: params.successUrl,
      customer: { email: params.email },
      metadata: checkoutMetadata(params),
    });
    if (!result.checkout_url) throw new Error("Creem checkout URL is missing");
    return { url: result.checkout_url };
  }

  createSubscriptionCheckout(params: CheckoutParams) {
    return this.checkout(params);
  }

  createOneTimeCheckout(params: OneTimeParams) {
    return this.checkout(params);
  }

  async createPortalSession(params: PortalParams): Promise<{ url: string }> {
    const result = await this.request<{ customer_portal_link: string }>(
      "POST",
      "/customers/billing",
      { customer_id: params.customerId }
    );
    return { url: result.customer_portal_link };
  }

  async cancelSubscription(providerSubscriptionId: string): Promise<void> {
    await this.request(
      "POST",
      `/subscriptions/${encodeURIComponent(providerSubscriptionId)}/cancel`,
      { mode: "scheduled" }
    );
  }

  async getSubscription(providerSubscriptionId: string): Promise<ProviderSubscription> {
    const sub = await this.request<CreemSubscription>(
      "GET",
      `/subscriptions?subscription_id=${encodeURIComponent(providerSubscriptionId)}`
    );
    const metadata = normalizeMetadata(sub.metadata);
    const period = typeof sub.product === "object" ? sub.product?.billing_period : undefined;
    return {
      id: sub.id,
      customerId: idOf(sub.customer),
      productId: idOf(sub.product),
      status: STATUS[sub.status] ?? "incomplete",
      interval: period === "every-year" ? "yearly" : period === "every-month" ? "monthly" : null,
      currentPeriodStart: parseDate(sub.current_period_start_date),
      currentPeriodEnd: parseDate(sub.current_period_end_date),
      cancelAtPeriodEnd: sub.status === "scheduled_cancel",
      canceledAt: parseDate(sub.canceled_at),
      metadata,
    };
  }

  parseWebhookEvent(body: string, headers: Headers): ProviderWebhookEvent {
    verifyHexHmac(body, headers.get("creem-signature"), requirePaymentEnv("CREEM_WEBHOOK_SECRET"));
    const event = JSON.parse(body) as { id: string; eventType: string; object: unknown };
    const base = { id: event.id, type: event.eventType };

    if (event.eventType === "checkout.completed") {
      const checkout = event.object as CreemCheckout;
      const subscriptionId = idOf(checkout.subscription) ?? undefined;
      return {
        ...base,
        customerId: idOf(checkout.customer),
        metadata: normalizeMetadata(checkout.metadata),
        subscriptionId,
        periodPaid: subscriptionId !== undefined && checkout.order?.status === "paid",
        amountCents: checkout.order?.amount_paid ?? checkout.amount,
        currency: (checkout.order?.currency ?? checkout.currency)?.toUpperCase(),
        ...(!subscriptionId &&
          checkout.order?.status === "paid" && {
            purchase: {
              paymentId: checkout.id,
              checkoutId: checkout.id,
              orderId: checkout.order?.id,
              productId: idOf(checkout.product) ?? undefined,
              planKey: normalizeMetadata(checkout.metadata).planKey,
              paymentMethod: checkout.payment_method,
            },
          }),
      };
    }

    if (event.eventType?.startsWith("subscription.")) {
      const sub = event.object as CreemSubscription;
      return {
        ...base,
        customerId: idOf(sub.customer),
        metadata: normalizeMetadata(sub.metadata),
        subscriptionId: sub.id,
        periodPaid: event.eventType === "subscription.paid",
        amountCents: sub.last_transaction?.amount_paid,
        currency: sub.last_transaction?.currency,
      };
    }

    if (event.eventType === "refund.created" || event.eventType === "dispute.created") {
      const obj = event.object as CreemRefund | CreemDispute;
      const isRefund = event.eventType === "refund.created";
      const checkoutMeta =
        obj.checkout && typeof obj.checkout === "object" ? obj.checkout.metadata : undefined;
      const subMeta =
        obj.subscription && typeof obj.subscription === "object"
          ? obj.subscription.metadata
          : undefined;
      const amountCents = isRefund
        ? (obj as CreemRefund).refund_amount
        : (obj as CreemDispute).amount;
      const currency = isRefund
        ? (obj as CreemRefund).refund_currency
        : (obj as CreemDispute).currency;
      const order = typeof obj.order === "object" ? obj.order : undefined;
      return {
        ...base,
        customerId: idOf(obj.customer) ?? idOf(obj.transaction?.customer),
        subscriptionId: idOf(obj.subscription) ?? idOf(obj.transaction?.subscription) ?? undefined,
        metadata: normalizeMetadata(checkoutMeta ?? subMeta),
        amountCents,
        currency,
        reversal: {
          kind: isRefund ? "refund" : "dispute",
          reversalId: (obj as CreemRefund).id,
          paymentId: idOf(obj.checkout) ?? idOf(obj.order) ?? undefined,
          transactionId: idOf(obj.transaction) ?? undefined,
          orderId:
            fieldId(obj, "order_id") ??
            fieldId(obj.order, "id") ??
            (typeof obj.order === "string" ? obj.order : undefined),
          checkoutId: fieldId(obj, "checkout_id") ?? fieldId(obj.checkout, "id"),
          amountCents,
          totalPaidCents: obj.transaction?.amount_paid ?? order?.amount_paid ?? null,
          currency,
          reason: isRefund ? ((obj as CreemRefund).reason ?? null) : null,
        },
      };
    }

    return base;
  }
}

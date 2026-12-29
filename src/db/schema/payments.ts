import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
export const payments = pgTable(
  "payments",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    provider: text("provider").notNull().default("creem"),
    creemCheckoutId: text("creem_checkout_id"),
    creemOrderId: text("creem_order_id"),
    creemTransactionId: text("creem_transaction_id"),
    productId: text("product_id"),
    planKey: text("plan_key"),
    amountCents: integer("amount_cents").notNull(),
    refundedAmountCents: integer("refunded_amount_cents").notNull().default(0),
    currency: text("currency").notNull().default("USD"),
    status: text("status").notNull().default("paid"),
    paymentMethod: text("payment_method"),
    isInternal: boolean("is_internal").notNull().default(false),
    metadata: jsonb("metadata"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    refundedAt: timestamp("refunded_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    checkoutUnique: uniqueIndex("payments_creem_checkout_uidx").on(t.creemCheckoutId),
    orderUnique: uniqueIndex("payments_creem_order_uidx").on(t.creemOrderId),
    transactionUnique: uniqueIndex("payments_creem_transaction_uidx").on(t.creemTransactionId),
    userIdx: index("payments_user_idx").on(t.userId),
  })
);
export const analyticsEvents = pgTable(
  "analytics_events",
  {
    id: text("id").primaryKey(),
    eventType: text("event_type").notNull(),
    path: text("path").notNull(),
    locale: text("locale"),
    referrerHost: text("referrer_host"),
    utmSource: text("utm_source"),
    utmMedium: text("utm_medium"),
    utmCampaign: text("utm_campaign"),
    visitorHash: text("visitor_hash").notNull(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    isInternal: boolean("is_internal").notNull().default(false),
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    createdIdx: index("analytics_events_created_idx").on(t.createdAt),
    visitorIdx: index("analytics_events_visitor_idx").on(t.visitorHash),
  })
);

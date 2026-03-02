import { boolean, index, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "./auth";

export const subscription = pgTable(
  "subscription",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    provider: text("provider").$type<"stripe" | "creem">().notNull(),
    providerId: text("provider_id").notNull().unique(), // Stripe/Creem subscription ID
    planId: text("plan_id").notNull(), // e.g., "pro"
    status: text("status")
      .$type<"active" | "canceled" | "past_due" | "trialing" | "incomplete">()
      .notNull(),
    interval: text("interval").$type<"monthly" | "yearly">(),
    currentPeriodStart: timestamp("current_period_start"),
    currentPeriodEnd: timestamp("current_period_end"),
    cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
    canceledAt: timestamp("canceled_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => ({
    userIdIdx: index("subscription_user_id_idx").on(table.userId),
    statusIdx: index("subscription_status_idx").on(table.status),
    providerIdIdx: index("subscription_provider_id_idx").on(table.providerId),
  })
);

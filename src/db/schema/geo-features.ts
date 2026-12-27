import { index, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import type { GeoComparison } from "@/lib/geo-audit/compare";
import type { DeepScanResult } from "@/lib/geo-audit/deep-scan";

export const geoDeepScans = pgTable(
  "geo_deep_scans",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    url: text("url").notNull(),
    averageScore: integer("average_score").notNull(),
    result: jsonb("result").$type<DeepScanResult>().notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => ({
    userIdIdx: index("geo_deep_scans_user_id_idx").on(table.userId),
    createdAtIdx: index("geo_deep_scans_created_at_idx").on(table.createdAt),
  })
);

export const geoComparisons = pgTable(
  "geo_comparisons",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    targetDomain: text("target_domain").notNull(),
    result: jsonb("result").$type<GeoComparison>().notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => ({
    userIdIdx: index("geo_comparisons_user_id_idx").on(table.userId),
    targetIdx: index("geo_comparisons_target_domain_idx").on(table.targetDomain),
  })
);

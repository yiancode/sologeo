import { index, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import type { AuditIssue, GeoAuditResult, StoredAuditChecks } from "@/lib/geo-audit";
export const geoAuditReports = pgTable(
  "geo_audit_reports",
  {
    id: text("id").primaryKey(),
    domain: text("domain").notNull(),
    url: text("url").notNull(),
    score: integer("score").notNull(),
    grade: text("grade").notNull(),
    summary: text("summary"),
    checks: jsonb("checks").$type<AuditIssue[] | StoredAuditChecks>().notNull(),
    patches: jsonb("patches").$type<GeoAuditResult["patches"]>().notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => ({
    domainIdx: index("geo_audit_reports_domain_idx").on(t.domain),
    domainCreatedIdx: index("geo_audit_reports_domain_created_idx").on(t.domain, t.createdAt),
  })
);
export type GeoAuditReport = typeof geoAuditReports.$inferSelect;

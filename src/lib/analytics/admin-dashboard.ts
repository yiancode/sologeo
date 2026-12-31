import { desc, gte } from "drizzle-orm";
import { db } from "@/db";
import { apiKey } from "@/db/schema/api-keys";
import { auditLog } from "@/db/schema/audit";
import { user } from "@/db/schema/auth";
import { geoAuditReports } from "@/db/schema/geo-audit-reports";
import { geoComparisons, geoDeepScans } from "@/db/schema/geo-features";
import { analyticsEvents, payments } from "@/db/schema/payments";
import { isInternalEmail } from "./internal";

export function toUtc8DateKey(value: Date | string) {
  const d = value instanceof Date ? value : new Date(value);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai" }).format(d);
}

export async function getAdminDashboard(scope: "external" | "all" = "external") {
  const since = new Date(Date.now() - 13 * 86400000);
  const users = await db
    .select({ id: user.id, email: user.email, createdAt: user.createdAt })
    .from(user);
  const internalIds = new Set(users.filter((u) => isInternalEmail(u.email)).map((u) => u.id));
  const includeUser = (id: string | null) => scope === "all" || !id || !internalIds.has(id);
  const events = await db
    .select()
    .from(analyticsEvents)
    .where(gte(analyticsEvents.createdAt, since));
  const paid = await db
    .select()
    .from(payments)
    .where(gte(payments.createdAt, since))
    .orderBy(desc(payments.createdAt))
    .limit(50);
  const audits = await db
    .select()
    .from(geoAuditReports)
    .where(gte(geoAuditReports.createdAt, since));
  const deepScans = await db.select().from(geoDeepScans);
  const comparisons = await db.select().from(geoComparisons);
  const keys = await db.select().from(apiKey).orderBy(desc(apiKey.createdAt)).limit(20);
  const mcpActivity = await db
    .select()
    .from(auditLog)
    .where(gte(auditLog.createdAt, since))
    .orderBy(desc(auditLog.createdAt))
    .limit(20);
  const filteredEvents = events.filter(
    (e) => scope === "all" || (!e.isInternal && includeUser(e.userId))
  );
  const filteredPaid = paid.filter(
    (p) =>
      p.status !== "refund_pending" && (scope === "all" || (!p.isInternal && includeUser(p.userId)))
  );
  const filteredAudits = audits.filter((a) => includeUser(a.userId));
  const filteredDeep = deepScans.filter((a) => includeUser(a.userId));
  const filteredComp = comparisons.filter((a) => includeUser(a.userId));
  const trend = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(Date.now() - (13 - i) * 86400000);
    const key = toUtc8DateKey(d);
    const ev = filteredEvents.filter((e) => toUtc8DateKey(e.createdAt) === key);
    const pay = filteredPaid.filter(
      (p) => toUtc8DateKey(p.paidAt ?? p.createdAt) === key && p.status === "paid"
    );
    return {
      date: key,
      pageviews: ev.filter((e) => e.eventType === "pageview").length,
      visitors: new Set(ev.filter((e) => e.eventType === "pageview").map((e) => e.visitorHash))
        .size,
      audits: ev.filter((e) => e.eventType === "audit_completed").length,
      signups: users.filter(
        (u) => (scope === "all" || !internalIds.has(u.id)) && toUtc8DateKey(u.createdAt) === key
      ).length,
      checkouts: ev.filter((e) => e.eventType === "checkout_started").length,
      paidOrders: pay.length,
      revenue: pay.reduce((s, p) => s + p.amountCents - p.refundedAmountCents, 0) / 100,
    };
  });
  const eventCount = (type: string) => filteredEvents.filter((e) => e.eventType === type).length;
  const gross = filteredPaid
    .filter((p) => p.status === "paid")
    .reduce((s, p) => s + p.amountCents, 0);
  const refunded = filteredPaid.reduce((s, p) => s + p.refundedAmountCents, 0);
  return {
    trend,
    funnel: {
      visitors: new Set(
        filteredEvents.filter((e) => e.eventType === "pageview").map((e) => e.visitorHash)
      ).size,
      audits: eventCount("audit_completed"),
      signups: Math.max(
        users.filter((u) => scope === "all" || !internalIds.has(u.id)).length,
        eventCount("signup")
      ),
      checkouts: eventCount("checkout_started"),
      paidOrders: filteredPaid.filter((p) => p.status === "paid").length,
    },
    geo: {
      audits: filteredAudits.length,
      deepScans: filteredDeep.length,
      comparisons: filteredComp.length,
      activeApiKeys: keys.filter((k) => !k.expiresAt || k.expiresAt > new Date()).length,
      recentKeys: keys,
      recentActivity: mcpActivity.filter(
        (a) => a.action.toLowerCase().includes("mcp") || a.action.toLowerCase().includes("api")
      ),
    },
    payments: {
      gross,
      refunded,
      net: gross - refunded,
      paidOrders: filteredPaid.filter((p) => p.status === "paid").length,
      refundedOrders: filteredPaid.filter((p) => p.refundedAmountCents > 0).length,
      recent: filteredPaid,
    },
    users: users.filter((u) => scope === "all" || !internalIds.has(u.id)),
  };
}

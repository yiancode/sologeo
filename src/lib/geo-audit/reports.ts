import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { geoAuditReports } from "@/db/schema";
import type { GeoAuditResult } from "@/lib/geo-audit";
export function normalizeDomain(input: string): string | null {
  try {
    if (
      !input ||
      [...input].some((char) => {
        const code = char.charCodeAt(0);
        return code < 32 || code === 127 || '<>"\\'.includes(char);
      }) ||
      /\s/.test(input.trim().replace(/^https?:\/\//i, ""))
    )
      return null;
    let s = input.trim();
    if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
    const u = new URL(s);
    if (u.username || u.password || !u.hostname || u.hostname.length > 253) return null;
    const h = u.hostname.toLowerCase().replace(/\.$/, "");
    if (
      h === "localhost" ||
      h.endsWith(".localhost") ||
      h.endsWith(".local") ||
      h.endsWith(".internal") ||
      h.endsWith(".lan") ||
      h.endsWith(".home") ||
      !h.includes(".") ||
      /^\d+(\.\d+){3}$/.test(h) ||
      h.includes(":")
    )
      return null;
    if (
      !/^[a-z0-9.-]+$/.test(h) ||
      h.split(".").some((x) => !x || x.length > 63 || x.startsWith("-") || x.endsWith("-"))
    )
      return null;
    return h;
  } catch {
    return null;
  }
}
export function scoreToGrade(s: number) {
  return s >= 90 ? "A" : s >= 80 ? "B" : s >= 70 ? "C" : s >= 60 ? "D" : ("F" as const);
}
export function buildScoreDelta(currentScore: number, previousScore: number | null) {
  return { previousScore, delta: previousScore === null ? null : currentScore - previousScore };
}
export function getReportPath(domain: string, locale?: string) {
  return `${locale && locale !== "en" ? `/${locale}` : ""}/reports/${encodeURIComponent(domain)}`;
}
export async function saveGeoAuditReport(result: GeoAuditResult) {
  const domain = normalizeDomain(result.url);
  if (!domain) return null;
  if (!process.env.DATABASE_URL) return null;
  try {
    const prev = await db
      .select({ score: geoAuditReports.score })
      .from(geoAuditReports)
      .where(eq(geoAuditReports.domain, domain))
      .orderBy(desc(geoAuditReports.createdAt))
      .limit(1);
    const id = crypto.randomUUID(),
      grade = scoreToGrade(result.score);
    await db.insert(geoAuditReports).values({
      id,
      domain,
      url: result.url,
      score: result.score,
      grade,
      summary: result.issues[0]?.message ?? null,
      checks: result.issues,
      patches: result.patches,
    });
    return { id, domain, ...buildScoreDelta(result.score, prev[0]?.score ?? null) };
  } catch {
    console.warn("Geo audit report persistence unavailable");
    return null;
  }
}
export async function getLatestDomainReport(input: string, historyLimit = 10) {
  const domain = normalizeDomain(input);
  if (!domain) return null;
  if (!process.env.DATABASE_URL) return null;
  try {
    const rows = await db
      .select()
      .from(geoAuditReports)
      .where(eq(geoAuditReports.domain, domain))
      .orderBy(desc(geoAuditReports.createdAt))
      .limit(Math.max(1, historyLimit));
    if (!rows.length) return null;
    const latest = rows[0];
    return {
      domain,
      latest,
      previousScore: rows[1]?.score ?? null,
      delta: rows[1] ? latest.score - rows[1].score : null,
      history: rows.map(({ id, score, grade, url, createdAt }) => ({
        id,
        score,
        grade,
        url,
        createdAt,
      })),
    };
  } catch {
    return null;
  }
}

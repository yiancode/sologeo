import { desc, eq, getTableColumns, sql } from "drizzle-orm";
import { db } from "@/db";
import { geoAuditReports } from "@/db/schema";
import type { GeoAuditResult, StoredAuditChecks } from "@/lib/geo-audit";
import { analyzeJsonLd } from "./jsonld";
import { parseRobotsTxt } from "./robots";
import { buildScoreDelta, normalizeDomain, scoreToGrade } from "./scoring";
import { reportInstant } from "./time";

export * from "./scoring";
export async function saveGeoAuditReport(result: GeoAuditResult, userId?: string | null) {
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
      userId: userId ?? null,
      domain,
      url: result.url,
      score: result.score,
      grade,
      summary: result.issues[0]?.message ?? null,
      checks: {
        issues: result.issues,
        breakdown: result.breakdown,
        crawler: result.crawler ?? parseRobotsTxt(""),
        jsonLd: result.jsonLd ?? analyzeJsonLd(""),
        visibility: result.visibility ?? { textLength: 0, h1Count: 0, h2Count: 0, csrShell: false },
      } satisfies StoredAuditChecks,
      patches: result.patches,
    });
    return { id, domain, ...buildScoreDelta(result.score, prev[0]?.score ?? null) };
  } catch {
    console.warn("Geo audit report persistence unavailable");
    return null;
  }
}

export type UserSiteHistoryRow = {
  id: string;
  domain: string;
  url: string;
  score: number;
  grade: string;
  createdAt: string | Date;
};

export type UserSiteHistory = UserSiteHistoryRow & {
  previousScore: number | null;
  delta: number | null;
};

export function aggregateUserSiteHistory(rows: UserSiteHistoryRow[]): UserSiteHistory[] {
  const byDomain = new Map<string, UserSiteHistory[]>();
  for (const row of rows) {
    const entries = byDomain.get(row.domain) ?? [];
    entries.push({ ...row, previousScore: null, delta: null });
    byDomain.set(row.domain, entries);
  }
  return [...byDomain.values()]
    .map((entries) => {
      entries.sort(
        (a, b) => reportInstant(b.createdAt).getTime() - reportInstant(a.createdAt).getTime()
      );
      const latest = entries[0];
      const previous = entries[1];
      return {
        ...latest,
        previousScore: previous?.score ?? null,
        delta: previous ? latest.score - previous.score : null,
      };
    })
    .sort((a, b) => reportInstant(b.createdAt).getTime() - reportInstant(a.createdAt).getTime());
}

export async function getUserSiteHistory(userId: string): Promise<UserSiteHistory[]> {
  if (!process.env.DATABASE_URL) return [];
  try {
    const rows = await db
      .select({
        id: geoAuditReports.id,
        domain: geoAuditReports.domain,
        url: geoAuditReports.url,
        score: geoAuditReports.score,
        grade: geoAuditReports.grade,
        createdAt: sql<
          string | Date
        >`(${geoAuditReports.createdAt} AT TIME ZONE current_setting('TimeZone'))`.mapWith(
          reportInstant
        ),
      })
      .from(geoAuditReports)
      .where(eq(geoAuditReports.userId, userId))
      .orderBy(desc(geoAuditReports.createdAt));
    return aggregateUserSiteHistory(rows);
  } catch {
    return [];
  }
}
export async function getLatestDomainReport(input: string, historyLimit = 10) {
  const domain = normalizeDomain(input);
  if (!domain) return null;
  if (!process.env.DATABASE_URL) return null;
  try {
    const rows = await db
      .select({
        ...getTableColumns(geoAuditReports),
        // Interpret the stored wall clock in the session zone before Drizzle assumes UTC.
        createdAt: sql<
          string | Date
        >`(${geoAuditReports.createdAt} AT TIME ZONE current_setting('TimeZone'))`.mapWith(
          reportInstant
        ),
      })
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

import type { AuditIssue } from "@/lib/geo-audit";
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

export const categories = [
  ["crawlability", 30],
  ["llms", 25],
  ["structuredData", 20],
  ["metadata", 25],
] as const;
function validAuditIssues(value: unknown): AuditIssue[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is AuditIssue => {
    if (!item || typeof item !== "object") return false;
    const issue = item as Record<string, unknown>;
    return (
      typeof issue.category === "string" &&
      typeof issue.message === "string" &&
      Number.isFinite(issue.deduction)
    );
  });
}

export function storedScores(value: unknown): Record<string, number> {
  const issues = validAuditIssues(value);
  return Object.fromEntries(
    categories.map(([key, max]) => [
      key,
      Math.max(
        0,
        max - issues.reduce((sum, item) => sum + (item.category === key ? item.deduction : 0), 0)
      ),
    ])
  );
}

export function reportChecks(value: unknown): {
  issues: AuditIssue[];
  breakdown?: Record<string, number>;
  crawler?: import("./robots").CrawlerBreakdown;
  jsonLd?: import("./jsonld").JsonLdAnalysis;
  visibility?: import("./visibility").HtmlVisibilityAnalysis;
} {
  if (Array.isArray(value)) return { issues: validAuditIssues(value) };
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return {
      issues: validAuditIssues(record.issues),
      breakdown: record.breakdown as Record<string, number> | undefined,
      crawler: record.crawler as ReturnType<typeof import("./robots").parseRobotsTxt> | undefined,
      jsonLd: record.jsonLd as import("./jsonld").JsonLdAnalysis | undefined,
      visibility: record.visibility as import("./visibility").HtmlVisibilityAnalysis | undefined,
    };
  }
  return { issues: [] };
}

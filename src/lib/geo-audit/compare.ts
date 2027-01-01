export const GEO_COMPARE_COST = 15;

import { auditSite, type GeoAuditResult } from "./index";

export type GeoComparison = {
  id?: string;
  target: GeoAuditResult;
  competitors: GeoAuditResult[];
  dimensions: Array<{ key: string; target: number; competitors: number[] }>;
  gaps: ComparisonGap[];
};

/** Structured gap data keeps persisted comparisons locale-neutral. */
export type ComparisonGap =
  | { code: "dimensionHigher"; params: { dimension: string; best: number; target: number } }
  | { code: "crawlerMatrix" }
  | { code: "jsonLdTypes" }
  | { code: "ssrVisibility" };

export function compareAudits(
  target: GeoAuditResult,
  competitors: GeoAuditResult[]
): GeoComparison {
  const keys = ["crawlability", "llms", "structuredData", "metadata"];
  const dimensions = keys.map((key) => ({
    key,
    target: target.breakdown[key] ?? 0,
    competitors: competitors.map((p) => p.breakdown[key] ?? 0),
  }));
  const gaps: ComparisonGap[] = dimensions.flatMap((dimension) => {
    const best = Math.max(dimension.target, ...dimension.competitors);
    return best > dimension.target
      ? [
          {
            code: "dimensionHigher",
            params: { dimension: dimension.key, best, target: dimension.target },
          },
        ]
      : [];
  });
  if (
    target.crawler &&
    competitors.some(
      (p) => p.crawler && Object.values(p.crawler.bots).some((b) => b.status === "allow")
    )
  )
    gaps.push({ code: "crawlerMatrix" });
  const targetJsonLd = target.jsonLd;
  if (
    targetJsonLd &&
    competitors.some((p) => (p.jsonLd?.types.length ?? 0) > targetJsonLd.types.length)
  )
    gaps.push({ code: "jsonLdTypes" });
  const targetVisibility = target.visibility;
  if (
    targetVisibility &&
    competitors.some((p) => (p.visibility?.textLength ?? 0) > targetVisibility.textLength)
  )
    gaps.push({ code: "ssrVisibility" });
  return { target, competitors, dimensions, gaps };
}

export async function runComparison(target: string, competitors: string[]): Promise<GeoComparison> {
  const targetUrl = new URL(target).href;
  const competitorUrls = competitors.map((value) => new URL(value).href);
  const unique = [...new Set(competitorUrls)].slice(0, 3);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const [targetAudit, ...competitorAudits] = await Promise.race([
      Promise.all([targetUrl, ...unique].map((url) => auditSite(url, { requireHomepage: true }))),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Comparison timed out")), 60_000);
      }),
    ]);
    return compareAudits(targetAudit, competitorAudits);
  } finally {
    clearTimeout(timer);
  }
}

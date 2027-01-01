import { analyzeJsonLd, getJsonLdCoverage, type JsonLdAnalysis } from "./jsonld";
import { generatePatches } from "./patches";
import { type CrawlerBreakdown, parseRobotsTxt } from "./robots";
import { readSafeText, safeFetch } from "./ssrf";
import { analyzeHtmlVisibility, type HtmlVisibilityAnalysis } from "./visibility";
export type AuditIssue = { category: string; message: string; deduction: number };
export type StoredAuditChecks = {
  issues: AuditIssue[];
  breakdown: Record<string, number>;
  crawler?: CrawlerBreakdown;
  jsonLd?: JsonLdAnalysis;
  visibility?: HtmlVisibilityAnalysis;
};
export type GeoAuditResult = {
  url: string;
  score: number;
  breakdown: Record<string, number>;
  issues: AuditIssue[];
  patches: ReturnType<typeof generatePatches>;
  crawler?: CrawlerBreakdown;
  jsonLd?: JsonLdAnalysis;
  visibility?: HtmlVisibilityAnalysis;
};
export function scoreAudit(f: {
  robots?: boolean;
  sitemap?: boolean;
  llms?: boolean;
  jsonld?: boolean;
  metadata?: boolean;
  crawler?: CrawlerBreakdown;
  jsonLd?: JsonLdAnalysis;
  visibility?: HtmlVisibilityAnalysis;
}) {
  // Legacy callers retain the original 30/25/20/25 rubric exactly. New audits
  // keep those four dimensions and spend their points on the detailed checks.
  if (!f.crawler && !f.jsonLd && !f.visibility) {
    const breakdown = {
      crawlability: f.robots && f.sitemap ? 30 : f.robots || f.sitemap ? 15 : 0,
      llms: f.llms ? 25 : 0,
      structuredData: f.jsonld ? 20 : 0,
      metadata: f.metadata ? 25 : 0,
    };
    return { breakdown, score: Object.values(breakdown).reduce((a, b) => a + b, 0) };
  }
  // Detailed weights remain 100 points: crawlability 10+10+10, llms.txt 25,
  // structured data 12+8, and metadata plus raw HTML visibility 15+10.
  const crawlerPoints = f.crawler
    ? Object.values(f.crawler.bots).reduce(
        (sum, item) => sum + (item.status === "allow" ? 2 : item.status === "unspecified" ? 1 : 0),
        0
      )
    : 0;
  const structuredPoints = f.jsonLd
    ? (f.jsonLd.validBlocks > 0 ? 12 : 0) + getJsonLdCoverage(f.jsonLd.types).points
    : f.jsonld
      ? 20
      : 0;
  const visibilityPoints = f.visibility
    ? Math.min(
        10,
        (f.visibility.textLength >= 300 ? 4 : f.visibility.textLength >= 100 ? 2 : 0) +
          (f.visibility.h1Count === 1 ? 3 : f.visibility.h1Count > 1 ? 1 : 0) +
          (f.visibility.h2Count > 0 ? 1 : 0) +
          (f.visibility.csrShell ? 0 : 2)
      )
    : 0;
  const breakdown = {
    crawlability: (f.robots ? 10 : 0) + (f.sitemap ? 10 : 0) + crawlerPoints,
    llms: f.llms ? 25 : 0,
    structuredData: structuredPoints,
    metadata: (f.metadata ? 15 : 0) + visibilityPoints,
  };
  return { breakdown, score: Object.values(breakdown).reduce((a, b) => a + b, 0) };
}

export class HomepageFetchError extends Error {
  constructor() {
    super("Could not fetch a site homepage. Check the URLs and try again.");
  }
}

export async function auditSite(
  raw: string,
  { requireHomepage = false } = {}
): Promise<GeoAuditResult> {
  const base = new URL(raw),
    issues: AuditIssue[] = [];
  let html = "",
    robots = false,
    sitemap = false,
    llms = false,
    jsonld = false,
    metadata = false;
  let crawler: CrawlerBreakdown = parseRobotsTxt(""),
    jsonLd: JsonLdAnalysis = analyzeJsonLd(""),
    visibility: HtmlVisibilityAnalysis = { textLength: 0, h1Count: 0, h2Count: 0, csrShell: false };
  let homepageTitle = "",
    homepageDescription = "";
  try {
    const r = await safeFetch(base.toString());
    html = await readSafeText(r);
    if (requireHomepage && (!r.ok || !html.trim())) throw new HomepageFetchError();
    metadata =
      /<title[^>]*>[^<]+<\/title>/i.test(html) && /<meta[^>]+name=["']description/i.test(html);
    homepageTitle =
      html
        .match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]
        ?.replace(/<[^>]+>/g, "")
        .trim() ?? "";
    homepageDescription =
      html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i)?.[1]?.trim() ??
      html.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i)?.[1]?.trim() ??
      "";
    jsonLd = analyzeJsonLd(html);
    jsonld = jsonLd.validBlocks > 0;
    visibility = analyzeHtmlVisibility(html);
  } catch (error) {
    if (error instanceof HomepageFetchError) throw error;
    if (requireHomepage) throw new HomepageFetchError();
    issues.push({
      category: "crawlability",
      message: "Homepage could not be fetched",
      deduction: 30,
    });
  }
  for (const [path, key] of [
    ["/robots.txt", "robots"],
    ["/sitemap.xml", "sitemap"],
    ["/llms.txt", "llms"],
  ] as const) {
    try {
      const r = await safeFetch(new URL(path, base).toString());
      if (r.ok) {
        if (key === "robots") {
          const t = await readSafeText(r);
          crawler = parseRobotsTxt(t);
          robots =
            /sitemap:/i.test(t) ||
            Object.values(crawler.bots).some((item) => item.status !== "unspecified");
        } else if (key === "sitemap") {
          const t = await readSafeText(r);
          sitemap = /<loc>/i.test(t);
        } else llms = (await readSafeText(r)).length > 20;
      }
    } catch {}
  }
  const s = scoreAudit({ robots, sitemap, llms, jsonld, metadata, crawler, jsonLd, visibility });
  if (s.breakdown.crawlability < 30)
    issues.push({
      category: "crawlability",
      message: "robots.txt or sitemap.xml needs attention",
      deduction: 30 - s.breakdown.crawlability,
    });
  if (!llms)
    issues.push({ category: "llms", message: "llms.txt unavailable or empty", deduction: 25 });
  if (!jsonld || jsonLd.missingTypes.length)
    issues.push({
      category: "structuredData",
      message: !jsonld
        ? "Missing parseable JSON-LD"
        : `Missing recommended JSON-LD types: ${jsonLd.missingTypes.join(", ")}`,
      deduction: 20 - s.breakdown.structuredData,
    });
  if (!metadata || visibility.csrShell || visibility.textLength < 100 || visibility.h1Count !== 1)
    issues.push({
      category: "metadata",
      message: !metadata
        ? "Missing title or description"
        : visibility.csrShell
          ? "Raw HTML is a client-rendered shell with little indexable text"
          : "Raw HTML content or heading structure needs attention",
      deduction: 25 - s.breakdown.metadata,
    });
  return {
    url: base.toString(),
    ...s,
    issues,
    patches: generatePatches(base.toString(), {
      title: homepageTitle,
      description: homepageDescription,
      crawler,
    }),
    crawler,
    jsonLd,
    visibility,
  };
}

import { generatePatches } from "./patches";
import { safeFetch } from "./ssrf";
export type AuditIssue = { category: string; message: string; deduction: number };
export type GeoAuditResult = {
  url: string;
  score: number;
  breakdown: Record<string, number>;
  issues: AuditIssue[];
  patches: ReturnType<typeof generatePatches>;
};
export function scoreAudit(f: {
  robots?: boolean;
  sitemap?: boolean;
  llms?: boolean;
  jsonld?: boolean;
  metadata?: boolean;
}) {
  const breakdown = {
    crawlability: f.robots && f.sitemap ? 30 : f.robots || f.sitemap ? 15 : 0,
    llms: f.llms ? 25 : 0,
    structuredData: f.jsonld ? 20 : 0,
    metadata: f.metadata ? 25 : 0,
  };
  return { breakdown, score: Object.values(breakdown).reduce((a, b) => a + b, 0) };
}
export async function auditSite(raw: string): Promise<GeoAuditResult> {
  const base = new URL(raw),
    issues: AuditIssue[] = [];
  let html = "",
    robots = false,
    sitemap = false,
    llms = false,
    jsonld = false,
    metadata = false;
  try {
    const r = await safeFetch(base.toString());
    html = await r.text();
    metadata =
      /<title[^>]*>[^<]+<\/title>/i.test(html) && /<meta[^>]+name=["']description/i.test(html);
    const scripts = [
      ...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi),
    ];
    jsonld = scripts.some((m) => {
      try {
        JSON.parse(m[1]);
        return true;
      } catch {
        return false;
      }
    });
  } catch {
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
          const t = await r.text();
          robots = /sitemap:/i.test(t) && /GPTBot|Googlebot|Bingbot/i.test(t);
        } else if (key === "sitemap") {
          const t = await r.text();
          sitemap = /<loc>/i.test(t);
        } else llms = (await r.text()).length > 20;
      }
    } catch {}
  }
  if (!robots)
    issues.push({
      category: "crawlability",
      message: "robots.txt missing Sitemap or crawler rules",
      deduction: 15,
    });
  if (!sitemap)
    issues.push({
      category: "crawlability",
      message: "sitemap.xml unavailable or empty",
      deduction: 15,
    });
  if (!llms)
    issues.push({ category: "llms", message: "llms.txt unavailable or empty", deduction: 25 });
  if (!jsonld)
    issues.push({
      category: "structuredData",
      message: "Missing parseable JSON-LD",
      deduction: 20,
    });
  if (!metadata)
    issues.push({ category: "metadata", message: "Missing title or description", deduction: 25 });
  const s = scoreAudit({ robots, sitemap, llms, jsonld, metadata });
  return { url: base.toString(), ...s, issues, patches: generatePatches(base.toString()) };
}

export const GEO_DEEP_SCAN_COST = 20;

import { auditSite, type GeoAuditResult } from "./index";
import { readSafeText, safeFetch } from "./ssrf";

const MAX_PAGES = 10;
const MAX_SITEMAP_BYTES = 1_000_000;
const KNOWN_SECOND_LEVEL = new Set(["co.uk", "org.uk", "ac.uk", "com.au", "co.jp", "com.cn"]);

export function registrableHost(hostname: string): string {
  const labels = hostname.toLowerCase().replace(/\.$/, "").split(".");
  if (labels.length <= 2) return labels.join(".");
  const suffix = labels.slice(-2).join(".");
  return (KNOWN_SECOND_LEVEL.has(suffix) ? labels.slice(-3) : labels.slice(-2)).join(".");
}

export function sameRegistrableHost(a: string, b: string): boolean {
  try {
    return registrableHost(new URL(a).hostname) === registrableHost(new URL(b).hostname);
  } catch {
    return false;
  }
}

function extractLocs(xml: string): string[] {
  return [...xml.matchAll(/<loc[^>]*>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1].trim());
}

function extractInternalLinks(html: string, base: URL): string[] {
  const links: string[] = [];
  for (const match of html.matchAll(/<a\b[^>]*href=["']([^"']+)["']/gi)) {
    try {
      const url = new URL(match[1], base);
      url.hash = "";
      if (["http:", "https:"].includes(url.protocol) && sameRegistrableHost(url.href, base.href)) {
        links.push(url.href);
      }
    } catch {}
  }
  return links;
}

async function fetchText(url: string, maxBytes = MAX_SITEMAP_BYTES): Promise<string> {
  const response = await safeFetch(url, {
    headers: { accept: "text/html,application/xml,text/plain" },
  });
  if (!response.ok) throw new Error(`Fetch failed: ${response.status}`);
  return readSafeText(response, maxBytes);
}

/** Discover up to ten same-site URLs from one sitemap index level and homepage links. */
export async function discoverCoreUrls(raw: string): Promise<string[]> {
  const base = new URL(raw);
  const found = new Set<string>([new URL(base.pathname || "/", base).href]);
  const sitemapUrls = new Set<string>([new URL("/sitemap.xml", base).href]);
  try {
    const robots = await fetchText(new URL("/robots.txt", base).href, 200_000);
    for (const line of robots.split(/\r?\n/)) {
      const match = line.match(/^\s*sitemap:\s*(\S+)/i);
      if (match && sameRegistrableHost(match[1], base.href)) sitemapUrls.add(match[1]);
    }
  } catch {}
  for (const sitemapUrl of [...sitemapUrls]) {
    try {
      const xml = await fetchText(sitemapUrl);
      const locs = extractLocs(xml);
      if (/<sitemapindex/i.test(xml)) {
        for (const child of locs.slice(0, 10)) {
          if (!sameRegistrableHost(child, base.href)) continue;
          try {
            for (const page of extractLocs(await fetchText(child))) {
              if (sameRegistrableHost(page, base.href)) found.add(new URL(page).href);
              if (found.size >= MAX_PAGES) break;
            }
          } catch {}
          if (found.size >= MAX_PAGES) break;
        }
      } else {
        for (const page of locs) {
          if (sameRegistrableHost(page, base.href)) found.add(new URL(page).href);
          if (found.size >= MAX_PAGES) break;
        }
      }
    } catch {}
    if (found.size >= MAX_PAGES) break;
  }
  if (found.size < MAX_PAGES) {
    try {
      const html = await fetchText(base.href, 2_000_000);
      for (const link of extractInternalLinks(html, base)) {
        found.add(link);
        if (found.size >= MAX_PAGES) break;
      }
    } catch {}
  }
  return [...found].slice(0, MAX_PAGES);
}

export type DeepScanResult = {
  url: string;
  pages: GeoAuditResult[];
  averageScore: number;
  worstPages: Array<{ url: string; score: number; issues: GeoAuditResult["issues"] }>;
  topIssues: Array<{ category: string; message: string; count: number; deduction: number }>;
};

export function aggregateDeepScan(url: string, pages: GeoAuditResult[]): DeepScanResult {
  const sorted = [...pages].sort((a, b) => a.score - b.score);
  const issueMap = new Map<
    string,
    { category: string; message: string; count: number; deduction: number }
  >();
  for (const page of pages)
    for (const issue of page.issues) {
      const key = `${issue.category}:${issue.message}`;
      const current = issueMap.get(key) ?? {
        category: issue.category,
        message: issue.message,
        count: 0,
        deduction: 0,
      };
      current.count += 1;
      current.deduction += issue.deduction;
      issueMap.set(key, current);
    }
  return {
    url,
    pages,
    averageScore: pages.length
      ? Math.round((pages.reduce((sum, p) => sum + p.score, 0) / pages.length) * 10) / 10
      : 0,
    worstPages: sorted.slice(0, 3).map((p) => ({ url: p.url, score: p.score, issues: p.issues })),
    topIssues: [...issueMap.values()]
      .sort((a, b) => b.count - a.count || b.deduction - a.deduction)
      .slice(0, 10),
  };
}

export async function runDeepScan(raw: string): Promise<DeepScanResult> {
  const urls = await Promise.race([
    discoverCoreUrls(raw),
    new Promise<string[]>((_, reject) =>
      setTimeout(() => reject(new Error("Discovery timed out")), 15_000)
    ),
  ]);
  const pages: GeoAuditResult[] = [];
  let cursor = 0;
  async function worker() {
    while (cursor < urls.length) {
      const current = urls[cursor++];
      try {
        pages.push(
          await Promise.race([
            auditSite(current),
            new Promise<GeoAuditResult>((_, reject) =>
              setTimeout(() => reject(new Error("Page timed out")), 20_000)
            ),
          ])
        );
      } catch {}
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  if (!pages.length) throw new Error("Deep scan could not fetch any page");
  return aggregateDeepScan(raw, pages);
}

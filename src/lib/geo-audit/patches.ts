import { siteConfig } from "@/config/site.config";
import type { CrawlerBreakdown } from "./robots";

type PatchOptions = {
  title?: string;
  description?: string;
  crawler?: CrawlerBreakdown;
  /** Same-site links discovered during an audit, suitable for an llms.txt index. */
  discoveredLinks?: string[];
};

const BOTS = [
  "Googlebot",
  "Bingbot",
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "PerplexityBot",
  "Google-Extended",
] as const;

function cleanText(value: string | undefined, fallback: string) {
  const text = value?.replace(/\s+/g, " ").trim();
  return text || fallback;
}

export function generatePatches(url = siteConfig.url, options: PatchOptions = {}) {
  const base = url.replace(/\/+$/, "");
  const title = cleanText(options.title, new URL(base).hostname);
  const description = cleanText(options.description, title);
  const crawler = options.crawler;
  const matrixNote = crawler
    ? `# Audit crawler matrix: ${BOTS.map((bot) => `${bot}=${(crawler.bots as Record<string, { status: string }>)[bot]?.status ?? "unspecified"}`).join(", ")}`
    : "# Audit crawler matrix: unavailable";
  const discoveredLinks = (options.discoveredLinks ?? []).flatMap((link) => {
    try {
      const candidate = new URL(link, base);
      if (candidate.origin !== new URL(base).origin) return [];
      candidate.hash = "";
      return [candidate.href.replace(/\/$/, "") || base];
    } catch {
      return [];
    }
  });
  const links = [...new Set([base, `${base}/sitemap.xml`, ...discoveredLinks])];
  const discoveredMarkdown = links
    .slice(2)
    .map((link) => `- [${new URL(link).pathname || "Home"}](${link})`)
    .join("\n");
  const robots = [
    matrixNote,
    "User-agent: *",
    "Allow: /",
    "",
    ...BOTS.flatMap((bot) => [`User-agent: ${bot}`, "Allow: /", ""]),
    `Sitemap: ${base}/sitemap.xml`,
  ].join("\n");
  return {
    robots,
    llms: `# ${title}\n\n> ${description}\n\n## English\n- [Home](${base})\n- [Sitemap](${base}/sitemap.xml)${discoveredMarkdown ? `\n${discoveredMarkdown}` : ""}\n## 中文\n- [首页](${base})\n- [站点地图](${base}/sitemap.xml)`,
    llmsFull: `# ${title}\n\n## English\n${description}\n\n## 中文\n${description}\n\n- [Home](${base})\n- [Sitemap](${base}/sitemap.xml)${discoveredMarkdown ? `\n${discoveredMarkdown}` : ""}\n`,
    jsonLd: JSON.stringify(
      {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "SoftwareApplication",
            name: title,
            url: base,
            description,
          },
          { "@type": "Organization", name: title, url: base },
          { "@type": "FAQPage", mainEntity: [] },
        ],
      },
      null,
      2
    ),
    metadata: `export const metadata = { title: ${JSON.stringify(title)}, description: ${JSON.stringify(description)}, alternates: { canonical: '${base}', languages: { en: '${base}', zh: '${base}/zh', 'x-default': '${base}' } } };`,
  };
}

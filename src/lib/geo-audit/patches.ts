import { siteConfig } from "@/config/site.config";
export function generatePatches(url = siteConfig.url) {
  const base = url.replace(/\/+$/, "");
  const bots = [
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
  ];
  return {
    robots: `User-agent: *\nAllow: /\n\n${bots.map((b) => `User-agent: ${b}\nAllow: /`).join("\n")}\n\nSitemap: ${base}/sitemap.xml`,
    llms: `# ${siteConfig.name}\n\n> ${siteConfig.description}\n\n## English\n- [Home](${base})\n- [Audit](${base}/audit)\n## 中文\n- [首页](${base}/zh)\n- [审计](${base}/zh/audit)`,
    llmsFull: `# ${siteConfig.name}\n\n## English\n${siteConfig.description}\n\n## 中文\n${siteConfig.description}\n`,
    jsonLd: JSON.stringify(
      {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "SoftwareApplication",
            name: siteConfig.name,
            url: base,
            description: siteConfig.description,
          },
          { "@type": "Organization", name: siteConfig.name, url: base },
          { "@type": "FAQPage", mainEntity: [] },
        ],
      },
      null,
      2
    ),
    metadata: `export const metadata = { alternates: { canonical: '${base}', languages: { en: '${base}', zh: '${base}/zh', 'x-default': '${base}' } } };`,
  };
}

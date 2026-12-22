import { siteConfig } from "@/config/site.config";
export function generatePatches(url = siteConfig.url) {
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
    robots: `User-agent: *\nAllow: /\n\n${bots.map((b) => `User-agent: ${b}\nAllow: /`).join("\n")}\n\nSitemap: ${url}/sitemap.xml`,
    llms: `# ${siteConfig.name}\n\n> ${siteConfig.description}\n\n## English\n- [Home](${url}/en)\n- [Audit](${url}/en/audit)\n## 中文\n- [首页](${url}/zh)\n- [审计](${url}/zh/audit)`,
    llmsFull: `# ${siteConfig.name}\n\n## English\n${siteConfig.description}\n\n## 中文\n${siteConfig.description}\n`,
    jsonLd: JSON.stringify(
      {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "SoftwareApplication",
            name: siteConfig.name,
            url,
            description: siteConfig.description,
          },
          { "@type": "Organization", name: siteConfig.name, url },
          { "@type": "FAQPage", mainEntity: [] },
        ],
      },
      null,
      2
    ),
    metadata: `export const metadata = { alternates: { canonical: '${url}', languages: { en: '${url}/en', zh: '${url}/zh' } } };`,
  };
}

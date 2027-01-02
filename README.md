# SoloGEO

[中文](README.zh-CN.md) · [Website](https://geo.ai80.vip) · [Source](https://github.com/yiancode/sologeo) · [Docs](https://geo.ai80.vip/docs)

SoloGEO checks how a public page describes itself to crawlers and AI assistants. Run a [free audit](https://geo.ai80.vip/audit), review the issues, apply selected patches and check the same URL after deployment.

## What the score measures

| Signal | Points |
| --- | ---: |
| Crawlability: robots.txt 10, sitemap.xml 10, five AI crawler rules 10 | 30 |
| llms.txt succeeds and is longer than 20 characters | 25 |
| Structured data: parseable JSON-LD 12, four recommended types 8 | 20 |
| Metadata 15 plus raw HTML visibility up to 10 | 25 |

The checks are deterministic. They cannot predict citations. [Patch examples](https://geo.ai80.vip/docs/fix-patches) cover robots.txt, llms.txt, llms-full.txt, JSON-LD and Next.js canonical and hreflang metadata. Replace sample content and review crawler permissions before publishing.

## Integrations

```sh
curl -X POST https://geo.ai80.vip/api/geo-audit \
  -H 'Content-Type: application/json' \
  -d '{"url":"https://geo.ai80.vip"}'
```

This public endpoint is rate-limited and checks outbound destinations for SSRF. Only submit public URLs. When `persisted` is true, `reportUrl` leads to a public domain report with up to ten results and a score change when available.

For [MCP](https://geo.ai80.vip/docs/mcp-server), create an [API key](https://geo.ai80.vip/settings/api-keys) and use Bearer authentication with Streamable HTTP at `https://geo.ai80.vip/api/mcp`. Try `audit_site_geo`, `generate_llms_txt` and `get_account_credits`. MCP audits cost no credits and do not save reports.

## Working on the project

The Next.js 15 app uses TypeScript and next-intl. Audit logic lives in `src/lib/geo-audit`. Velite builds paired English and Chinese MDX files from `content/docs` and `content/blog`.

Install dependencies with `pnpm install`. For local development, configure local values following `.env.example`, including a PostgreSQL database for reports and a Better Auth secret for accounts. Run `pnpm dev`. Verify changes with `pnpm typecheck`, `pnpm lint`, `pnpm test` and `pnpm build`.

[Pricing](https://geo.ai80.vip/pricing) · [Support](mailto:support@ai80.vip)

# SoloGEO

SoloGEO is an MIT-licensed, clean-room SoloSaaS-derived Next.js MVP for Build in Public Day 1 at [geo.ai80.vip](https://geo.ai80.vip). It audits sites for Generative Engine Optimization with a deterministic 100-point rubric and copy-ready fixes.

## MVP

- Crawlability and AI crawler checks, `llms.txt`, JSON-LD, metadata, canonical and hreflang scoring
- Creem is the primary Merchant of Record, with Stripe, Polar and Dodo preserved through the gateway abstraction
- Rate-limited, SSRF-aware public `POST /api/geo-audit`
- MCP tools `audit_site_geo` and `generate_llms_txt`
- English and Chinese audit UI with private-by-default report scaffold

Copy `.env.example` to `.env.local` and provide your own credentials. Run `pnpm dev`.

Origin attribution remains with the MIT-licensed SoloSaaS project.

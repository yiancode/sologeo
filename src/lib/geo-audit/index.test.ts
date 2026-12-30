import assert from "node:assert/strict";
import test from "node:test";
import { scoreAudit } from "./index";
import { analyzeJsonLd } from "./jsonld";
import { generatePatches } from "./patches";
import { checkGeoAuditRateLimit, getClientIp } from "./rate-limit";
import { parseRobotsTxt } from "./robots";
import { assertSafeUrl } from "./ssrf";

test("scores full rubric", () =>
  assert.equal(
    scoreAudit({ robots: true, sitemap: true, llms: true, jsonld: true, metadata: true }).score,
    100
  ));
test("patches include AI crawlers and bilingual links", () => {
  const p = generatePatches("https://example.com");
  assert.match(p.robots, /GPTBot/);
  assert.match(p.llms, /中文/);
});

test("SSRF protection rejects local, private, credentialed, and non-HTTP URLs", async () => {
  const blocked = [
    "http://localhost",
    "https://service.local",
    "https://service.internal",
    "file:///etc/passwd",
    "ftp://example.com/file",
    "https://user:pass@example.com",
    "http://127.0.0.1",
    "http://10.0.0.1",
    "http://192.168.1.1",
    "http://192.0.2.1",
    "http://198.51.100.1",
    "http://203.0.113.1",
    "http://169.254.169.254",
    "http://172.16.0.1",
    "http://[::1]",
    "http://[fc00::1]",
    "http://[fe80::1]",
    "http://[2001:db8::1]",
    "http://[::ffff:127.0.0.1]",
  ];
  for (const url of blocked) await assert.rejects(() => assertSafeUrl(url));
});

test("SSRF protection allows public HTTPS URLs", async () => {
  const url = await assertSafeUrl("https://1.1.1.1");
  assert.equal(url.protocol, "https:");
});

test("GEO rubric awards 100 points and deducts each missing area", () => {
  assert.equal(scoreAudit({}).score, 0);
  assert.equal(scoreAudit({ llms: true }).score, 25);
  assert.equal(scoreAudit({ jsonld: true, metadata: true }).score, 45);
  assert.equal(scoreAudit({ robots: true }).score, 15);
  assert.equal(
    scoreAudit({ robots: true, sitemap: true, llms: true, jsonld: true, metadata: true }).score,
    100
  );
});

test("detailed JSON-LD coverage awards two points per satisfied requirement", () => {
  const jsonLd = analyzeJsonLd(`
    <script type="application/ld+json">{"@type":"Organization"}</script>
    <script type="application/ld+json">{"@type":"WebSite"}</script>
    <script type="application/ld+json">{"@type":"SoftwareApplication"}</script>
    <script type="application/ld+json">{"@type":"FAQPage"}</script>
  `);
  assert.equal(scoreAudit({ jsonLd, metadata: true }).breakdown.structuredData, 20);

  const withoutWebSite = analyzeJsonLd(`
    <script type="application/ld+json">{"@type":"Organization"}</script>
    <script type="application/ld+json">{"@type":"SoftwareApplication"}</script>
    <script type="application/ld+json">{"@type":"FAQPage"}</script>
  `);
  assert.equal(scoreAudit({ jsonLd: withoutWebSite, metadata: true }).breakdown.structuredData, 18);
});

test("getClientIp prefers the first forwarded address and rejects unsafe values", () => {
  assert.equal(
    getClientIp(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" })),
    "203.0.113.7"
  );
  assert.equal(getClientIp(new Headers({ "x-real-ip": "2001:db8::1" })), "2001:db8::1");
  assert.equal(getClientIp(new Headers({ "x-forwarded-for": "evil.example" })), "unknown");
});

test("geo audit rate limit rejects the 21st request with Retry-After", async () => {
  const headers = new Headers({ "x-forwarded-for": "198.51.100.42" });
  let last: Awaited<ReturnType<typeof checkGeoAuditRateLimit>> | undefined;
  for (let i = 0; i < 21; i++) last = await checkGeoAuditRateLimit(headers);
  assert.equal(last?.result.success, false);
  assert.ok(Number(last?.headers["Retry-After"]) >= 1);
  assert.equal(last?.headers["X-RateLimit-Limit"], "20");
});

test("generatePatches only includes universal links by default", () => {
  const p = generatePatches("https://example.com/");
  assert.match(p.llms, /\[Home\]\(https:\/\/example\.com\)/);
  assert.match(p.llms, /\[Sitemap\]\(https:\/\/example\.com\/sitemap\.xml\)/);
  assert.doesNotMatch(p.llms, /example\.com\/audit/);
  assert.doesNotMatch(p.llms, /example\.com\/zh/);
  assert.doesNotMatch(p.llms, /example\.com\/en/);
});

test("generatePatches includes same-site discovered links only", () => {
  const p = generatePatches("https://example.com/", {
    discoveredLinks: ["https://example.com/docs", "https://other.example/docs", "/pricing#plans"],
  });
  assert.match(p.llms, /example\.com\/docs/);
  assert.match(p.llms, /example\.com\/pricing/);
  assert.doesNotMatch(p.llms, /other\.example/);
});

test("generatePatches uses audited homepage metadata instead of product metadata", () => {
  const p = generatePatches("https://audited.example/", {
    title: "Audited Product",
    description: "A site-specific description",
  });
  assert.match(p.llms, /# Audited Product/);
  assert.match(p.llmsFull, /A site-specific description/);
  assert.match(p.jsonLd, /Audited Product/);
  assert.doesNotMatch(p.llms, /SoloGEO/);
  assert.doesNotMatch(p.jsonLd, /GEO Audit \+ Fix Patches \+ MCP/);
});

test("generatePatches recommends allowing blocked AI crawlers", () => {
  const p = generatePatches("https://audited.example", {
    crawler: parseRobotsTxt("User-agent: GPTBot\nDisallow: /\n"),
  });
  assert.match(p.robots, /User-agent: GPTBot\nAllow: \/\n/);
  assert.doesNotMatch(p.robots, /User-agent: GPTBot\nDisallow:/);
  assert.match(p.robots, /GPTBot=block/);
});

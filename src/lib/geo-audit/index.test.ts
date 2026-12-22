import assert from "node:assert/strict";
import test from "node:test";
import { scoreAudit } from "./index";
import { generatePatches } from "./patches";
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
    "http://169.254.169.254",
    "http://172.16.0.1",
    "http://[::1]",
    "http://[fc00::1]",
    "http://[fe80::1]",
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

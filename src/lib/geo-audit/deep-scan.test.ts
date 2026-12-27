import assert from "node:assert/strict";
import test from "node:test";
import { aggregateDeepScan, registrableHost, sameRegistrableHost } from "./deep-scan";
import type { GeoAuditResult } from "./index";

const page = (
  url: string,
  score: number,
  issues: GeoAuditResult["issues"] = []
): GeoAuditResult => ({
  url,
  score,
  issues,
  breakdown: { crawlability: score, llms: 0, structuredData: 0, metadata: 0 },
  patches: { robots: "", llms: "", llmsFull: "", jsonLd: "", metadata: "" },
});
test("deep scan aggregation ranks pages and issues", () => {
  const result = aggregateDeepScan("https://example.com", [
    page("https://example.com/a", 80, [{ category: "llms", message: "missing", deduction: 25 }]),
    page("https://example.com/b", 40, [{ category: "llms", message: "missing", deduction: 25 }]),
  ]);
  assert.equal(result.averageScore, 60);
  assert.equal(result.worstPages[0].url, "https://example.com/b");
  assert.equal(result.topIssues[0].count, 2);
});
test("discovered URLs stay on the registrable host", () => {
  assert.equal(registrableHost("www.example.co.uk"), "example.co.uk");
  assert.equal(sameRegistrableHost("https://a.example.com/x", "https://b.example.com/y"), true);
  assert.equal(sameRegistrableHost("https://example.com", "https://example.net"), false);
});

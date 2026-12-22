import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { GeoAuditResult } from "./index";
import {
  buildScoreDelta,
  getLatestDomainReport,
  getReportPath,
  normalizeDomain,
  saveGeoAuditReport,
  scoreToGrade,
} from "./reports";

describe("reports", () => {
  it("normalizes valid domains", () => {
    for (const [i, o] of [
      ["Example.COM", "example.com"],
      ["example.com.", "example.com"],
      ["https://Example.com:443/a?q=1", "example.com"],
      [`https://solo.ai80.vip/${"a".repeat(1000)}`, "solo.ai80.vip"],
    ] as const)
      assert.equal(normalizeDomain(i), o);
  });
  it("rejects unsafe domains", () => {
    for (const x of [
      "localhost",
      "127.0.0.1",
      "10.0.0.1",
      "[::1]",
      "foo.local",
      "foo.internal",
      "foo bar.com",
      'foo".com',
      "single",
    ])
      assert.equal(normalizeDomain(x), null);
  });
  it("grades and deltas", () => {
    assert.equal(scoreToGrade(95), "A");
    assert.equal(scoreToGrade(85), "B");
    assert.equal(scoreToGrade(75), "C");
    assert.equal(scoreToGrade(65), "D");
    assert.equal(scoreToGrade(40), "F");
    assert.deepEqual(buildScoreDelta(80, null), { previousScore: null, delta: null });
    assert.deepEqual(buildScoreDelta(80, 60), { previousScore: 60, delta: 20 });
    assert.deepEqual(buildScoreDelta(60, 80), { previousScore: 80, delta: -20 });
    assert.deepEqual(buildScoreDelta(80, 80), { previousScore: 80, delta: 0 });
  });
  it("path and fallback", async () => {
    assert.equal(getReportPath("solo.ai80.vip", "en"), "/reports/solo.ai80.vip");
    assert.equal(getReportPath("solo.ai80.vip", "zh"), "/zh/reports/solo.ai80.vip");
    const old = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    assert.equal(
      await saveGeoAuditReport({
        url: "https://solo.ai80.vip",
        score: 80,
        breakdown: {},
        issues: [],
        patches: { robots: "", llms: "", llmsFull: "", jsonLd: "", metadata: "" },
      } as GeoAuditResult),
      null
    );
    assert.equal(await getLatestDomainReport("solo.ai80.vip"), null);
    if (old) process.env.DATABASE_URL = old;
  });
});

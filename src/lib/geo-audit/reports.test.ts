import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { GeoAuditResult } from "./index";
import {
  aggregateUserSiteHistory,
  buildScoreDelta,
  getLatestDomainReport,
  getReportPath,
  normalizeDomain,
  reportChecks,
  saveGeoAuditReport,
  scoreToGrade,
  storedScores,
} from "./reports";

describe("reports", () => {
  it("normalizes valid domains", () => {
    for (const [i, o] of [
      ["Example.COM", "example.com"],
      ["example.com.", "example.com"],
      ["https://Example.com:443/a?q=1", "example.com"],
      [`https://geo.ai80.vip/${"a".repeat(1000)}`, "geo.ai80.vip"],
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
  it("normalizes stored checks in both legacy and current shapes", () => {
    const issue = { category: "llms", message: "Missing llms.txt", deduction: 25 };
    assert.deepEqual(reportChecks([issue]), { issues: [issue] });
    assert.deepEqual(reportChecks({ issues: [issue], breakdown: { llms: 0 } }), {
      issues: [issue],
      breakdown: { llms: 0 },
      crawler: undefined,
      jsonLd: undefined,
      visibility: undefined,
    });
    assert.deepEqual(reportChecks(null), { issues: [] });
    assert.deepEqual(reportChecks({ issues: [null, { category: "llms" }, "garbage", issue] }), {
      issues: [issue],
      breakdown: undefined,
      crawler: undefined,
      jsonLd: undefined,
      visibility: undefined,
    });
    assert.deepEqual(storedScores({ nope: true }), {
      crawlability: 30,
      llms: 25,
      structuredData: 20,
      metadata: 25,
    });
  });
  it("aggregates each user's latest site score and orders sites by latest audit", () => {
    const rows = [
      {
        id: "old-alpha",
        domain: "alpha.example",
        url: "https://alpha.example",
        score: 61,
        grade: "D",
        createdAt: "2026-12-20T10:00:00.000Z",
      },
      {
        id: "beta-latest",
        domain: "beta.example",
        url: "https://beta.example",
        score: 88,
        grade: "B",
        createdAt: "2026-12-26T12:00:00.000Z",
      },
      {
        id: "alpha-latest",
        domain: "alpha.example",
        url: "https://alpha.example",
        score: 79,
        grade: "C",
        createdAt: "2026-12-27T08:30:00.000Z",
      },
      {
        id: "old-beta",
        domain: "beta.example",
        url: "https://beta.example",
        score: 80,
        grade: "B",
        createdAt: new Date("2026-12-25T09:00:00.000Z"),
      },
      {
        id: "single",
        domain: "single.example",
        url: "https://single.example",
        score: 94,
        grade: "A",
        createdAt: "2026-12-24T09:00:00.000Z",
      },
    ];

    assert.deepEqual(aggregateUserSiteHistory(rows), [
      {
        ...rows[2],
        previousScore: 61,
        delta: 18,
      },
      {
        ...rows[1],
        previousScore: 80,
        delta: 8,
      },
      {
        ...rows[4],
        previousScore: null,
        delta: null,
      },
    ]);
  });
  it("path and fallback", async () => {
    assert.equal(getReportPath("geo.ai80.vip", "en"), "/reports/geo.ai80.vip");
    assert.equal(getReportPath("geo.ai80.vip", "zh"), "/zh/reports/geo.ai80.vip");
    const old = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    assert.equal(
      await saveGeoAuditReport({
        url: "https://geo.ai80.vip",
        score: 80,
        breakdown: {},
        issues: [],
        patches: { robots: "", llms: "", llmsFull: "", jsonLd: "", metadata: "" },
      } as GeoAuditResult),
      null
    );
    assert.equal(await getLatestDomainReport("geo.ai80.vip"), null);
    if (old) process.env.DATABASE_URL = old;
  });
});

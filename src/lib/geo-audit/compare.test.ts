import assert from "node:assert/strict";
import test from "node:test";
import { compareAudits } from "./compare";
import type { GeoAuditResult } from "./index";

const make = (score: number): GeoAuditResult => ({
  url: "https://example.com",
  score,
  breakdown: { crawlability: score, llms: 0, structuredData: 0, metadata: 0 },
  issues: [],
  patches: { robots: "", llms: "", llmsFull: "", jsonLd: "", metadata: "" },
});
test("comparison exposes competitor gaps", () => {
  const result = compareAudits(make(20), [make(80)]);
  assert.ok(
    result.gaps.some(
      (gap) => gap.code === "dimensionHigher" && gap.params.dimension === "crawlability"
    )
  );
  assert.equal(result.dimensions[0].competitors[0], 80);
});

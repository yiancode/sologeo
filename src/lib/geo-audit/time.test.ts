import assert from "node:assert/strict";
import test from "node:test";
import { formatReportTime, reportInstant } from "./time";

test("report timestamps preserve the instant across the UTC date boundary", () => {
  const date = reportInstant("2026-12-25 01:26:48+08");
  assert.equal(date.toISOString(), "2026-12-24T17:26:48.000Z");
  assert.deepEqual(reportInstant(date), date);
  assert.match(formatReportTime(date, "en"), /Dec 24, 2026, 5:26:48\sPM UTC/);
  const zh = formatReportTime(date, "zh");
  assert.match(zh, /2026年12月24日.*17:26:48/);
  assert.match(zh, /UTC/);
});

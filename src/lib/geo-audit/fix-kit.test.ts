import assert from "node:assert/strict";
import test from "node:test";
import { generateFixKit, previewFixKit } from "./fix-kit";
import type { GeoAuditResult } from "./index";

test("fix kit is tailored and preview contains one artifact", () => {
  const result = {
    url: "https://example.com",
    score: 50,
    breakdown: {},
    issues: [{ category: "llms", message: "missing", deduction: 25 }],
    patches: { llms: "llms", llmsFull: "full", robots: "robots", jsonLd: "json", metadata: "meta" },
  } as GeoAuditResult;
  const kit = generateFixKit(result);
  assert.match(kit.prompt, /example.com/);
  assert.equal(kit["llms.txt"], "full");
  assert.equal(previewFixKit(result).preview, "full");
  assert.equal("prompt" in previewFixKit(result), false);
});

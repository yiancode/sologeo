import assert from "node:assert/strict";
import test from "node:test";
import { analyzeHtmlVisibility } from "./visibility";

test("visibility analysis recognizes server-rendered content and heading structure", () => {
  const result = analyzeHtmlVisibility(`
    <header>Menu</header><main><h1>GEO audit</h1><h2>Summary</h2><p>${"Useful content ".repeat(30)}</p></main><footer>Links</footer>
  `);
  assert.ok(result.textLength > 300);
  assert.equal(result.h1Count, 1);
  assert.equal(result.h2Count, 1);
  assert.equal(result.csrShell, false);
});

test("visibility analysis detects an empty client-rendered shell", () => {
  const result = analyzeHtmlVisibility(
    '<html><body><div id="root"></div><script src="app.js"></script></body></html>'
  );
  assert.equal(result.textLength, 0);
  assert.equal(result.csrShell, true);
});

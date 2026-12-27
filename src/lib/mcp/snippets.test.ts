import assert from "node:assert/strict";
import test from "node:test";
import { buildMcpSnippets, MCP_ENDPOINT } from "./snippets";

test("builds valid setup snippets for each supported client", () => {
  const snippets = buildMcpSnippets();
  assert.deepEqual(
    snippets.map(({ name }) => name),
    ["Cursor", "Claude Code", "Codex CLI"]
  );

  const cursor = JSON.parse(snippets[0].value) as {
    mcpServers: { SoloGEO: { url: string; headers: { Authorization: string } } };
  };
  assert.equal(cursor.mcpServers.SoloGEO.url, MCP_ENDPOINT);
  assert.equal(cursor.mcpServers.SoloGEO.headers.Authorization, "Bearer YOUR_API_KEY");

  assert.match(
    snippets[1].value,
    /^claude mcp add --transport http SoloGEO https:\/\/geo\.ai80\.vip\/api\/mcp --header /
  );
  assert.match(snippets[1].value, /Authorization: Bearer YOUR_API_KEY/);

  assert.match(
    snippets[2].value,
    /^codex mcp add SoloGEO --url https:\/\/geo\.ai80\.vip\/api\/mcp/
  );
  assert.match(snippets[2].value, /\[mcp_servers\.SoloGEO\]/);
  assert.match(snippets[2].value, /http_headers = \{ Authorization = "Bearer YOUR_API_KEY" \}/);
  assert.doesNotMatch(snippets[2].value, /--header/);
});

test("uses a supplied key without ever falling back to an empty header", () => {
  const [cursor] = buildMcpSnippets("sk-test");
  assert.match(cursor.value, /Bearer sk-test/);
  const [fallback] = buildMcpSnippets("");
  assert.match(fallback.value, /Bearer YOUR_API_KEY/);
});

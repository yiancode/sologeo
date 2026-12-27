import assert from "node:assert/strict";
import test from "node:test";
import { parseBearerKey } from "@/lib/api-keys";
import { handleMcpPost } from "./http";
import { ErrorCode, MODERN_VERSION } from "./protocol";
import { mcpServer } from "./server";

const APP_URL = "https://app.test";
const authenticate = async (header: string | null) =>
  header === "Bearer good" ? { id: "u1", email: "a@example.com", apiKeyId: "k1" } : null;

async function post(body: unknown, headers: Record<string, string> = {}) {
  const response = await handleMcpPost(
    new Request(`${APP_URL}/api/mcp`, {
      method: "POST",
      headers: { authorization: "Bearer good", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    { server: mcpServer, appUrl: APP_URL, authenticate }
  );
  const text = await response.text();
  return {
    status: response.status,
    headers: response.headers,
    json: text ? JSON.parse(text) : null,
  };
}

const legacy = (method: string, params: object = {}, headers?: Record<string, string>) =>
  post(
    { jsonrpc: "2.0", id: 1, method, params },
    { "mcp-protocol-version": "2025-11-25", ...headers }
  );

function modern(method: string, params: Record<string, unknown> = {}, headers = {}) {
  const name = (params.name ?? params.uri) as string | undefined;
  return post(
    {
      jsonrpc: "2.0",
      id: "a",
      method,
      params: {
        ...params,
        _meta: {
          "io.modelcontextprotocol/protocolVersion": MODERN_VERSION,
          "io.modelcontextprotocol/clientInfo": { name: "test", version: "1" },
          "io.modelcontextprotocol/clientCapabilities": {},
        },
      },
    },
    {
      "mcp-protocol-version": MODERN_VERSION,
      "mcp-method": method,
      ...(name && { "mcp-name": name }),
      ...headers,
    }
  );
}

test("auth: requires a valid key and an allowed origin", async () => {
  const body = { jsonrpc: "2.0", id: 1, method: "tools/list" };
  for (const authorization of ["", "Bearer bad", "good"]) {
    const reply = await post(body, { authorization });
    assert.equal(reply.status, 401);
    assert.match(reply.headers.get("www-authenticate") ?? "", /^Bearer/);
  }
  assert.equal((await post(body, { origin: "https://evil.test" })).status, 403);
  assert.equal((await post(body, { origin: "null" })).status, 403);
  assert.equal((await post(body, { origin: APP_URL })).status, 200);
});

test("auth: only well-formed keys reach the database", () => {
  const key = `sk-${"a1".repeat(32)}`;
  assert.equal(parseBearerKey(`Bearer ${key}`), key);
  assert.equal(parseBearerKey(`bearer ${key}`), key);
  for (const bad of [null, "", key, `Basic ${key}`, "Bearer sk-short", `Bearer ${key} x`]) {
    assert.equal(parseBearerKey(bad), null);
  }
});

test("legacy: initialize handshake and version negotiation", async () => {
  const init = (protocolVersion: string) =>
    post({ jsonrpc: "2.0", id: 0, method: "initialize", params: { protocolVersion } });
  const { json, headers } = await init("2025-06-18");
  assert.equal(json.id, 0);
  assert.equal(json.result.protocolVersion, "2025-06-18");
  assert.deepEqual(json.result.capabilities, { tools: {}, resources: {} });
  assert.equal(json.result.serverInfo.name, "sologeo");
  assert.equal(headers.get("mcp-session-id"), null);
  assert.equal((await init("1999-01-01")).json.result.protocolVersion, "2025-11-25");

  const ack = await post({ jsonrpc: "2.0", method: "notifications/initialized" });
  assert.equal(ack.status, 202);
  assert.equal(ack.json, null);
});

test("tools/list exposes definitions without implementation details", async () => {
  const { json } = await legacy("tools/list");
  assert.deepEqual(
    json.result.tools.map((tool: { name: string }) => tool.name),
    [
      "audit_site_geo",
      "get_geo_fix_patches",
      "compare_sites_geo",
      "generate_llms_txt",
      "get_account_credits",
      "list_organizations",
    ]
  );
  assert.equal(
    json.result.tools.some((tool: { name: string }) =>
      ["list_ai_models", "generate_completion"].includes(tool.name)
    ),
    false
  );
  assert.equal(json.result.tools[2].inputSchema.type, "object");
  assert.deepEqual(json.result.tools[2].inputSchema.required, ["target", "competitors"]);
  assert.equal("resultType" in json.result, false);
});

test("tools/call validates and runs the free llms.txt tool", async () => {
  const result = await legacy("tools/call", { name: "generate_llms_txt" });
  assert.equal(result.json.result.isError, false);
  assert.match(result.json.result.structuredContent.llms, /## English/);
  assert.match(result.json.result.structuredContent.llms_full, /## 中文/);
  assert.deepEqual(
    JSON.parse(result.json.result.content[0].text),
    result.json.result.structuredContent
  );
});

test("tools/call rejects removed generic AI tools", async () => {
  for (const name of ["list_ai_models", "generate_completion"]) {
    const reply = await legacy("tools/call", { name });
    assert.equal(reply.json.error.code, ErrorCode.InvalidParams);
  }
});

test("tools/call reports invalid GEO input to the model", async () => {
  const invalid = await legacy("tools/call", {
    name: "audit_site_geo",
    arguments: { url: "" },
  });
  assert.equal(invalid.json.result.isError, true);
  assert.match(invalid.json.result.content[0].text, /Invalid arguments/);
});

test("tools/call reports unknown tools as protocol errors", async () => {
  const unknown = await legacy("tools/call", { name: "rm_rf" });
  assert.equal(unknown.json.error.code, ErrorCode.InvalidParams);
});

test("resources can be listed and read", async () => {
  const list = await legacy("resources/list");
  assert.ok(list.json.result.resources.every((item: object) => !("read" in item)));
  assert.deepEqual(
    list.json.result.resources.map((item: { uri: string }) => item.uri),
    ["sologeo://account", "sologeo://plans"]
  );
  const read = await legacy("resources/read", { uri: "sologeo://plans" });
  assert.ok(JSON.parse(read.json.result.contents[0].text).plans.length > 0);
  const missing = await legacy("resources/read", { uri: "file:///etc/passwd" });
  assert.equal(missing.json.error.code, -32002);
});

test("modern: discover, result type and cache hints", async () => {
  const discover = await modern("server/discover");
  assert.equal(discover.status, 200);
  assert.equal(discover.json.result.resultType, "complete");
  assert.ok(discover.json.result.supportedVersions.includes(MODERN_VERSION));
  assert.equal(discover.json.result._meta["io.modelcontextprotocol/serverInfo"].name, "sologeo");
  const list = await modern("tools/list");
  assert.equal(list.json.result.cacheScope, "public");
  const read = await modern("resources/read", { uri: "sologeo://plans" });
  assert.equal(read.json.result.cacheScope, "private");
  assert.equal((await modern("initialize")).status, 404);
});

test("modern: headers must match the body", async () => {
  const call = { name: "generate_llms_txt" };
  for (const headers of [
    { "mcp-name": "get_account_credits" },
    { "mcp-method": "tools/list" },
    { "mcp-protocol-version": "2025-11-25" },
  ]) {
    const reply = await modern("tools/call", call, headers);
    assert.equal(reply.status, 400);
    assert.equal(reply.json.error.code, ErrorCode.HeaderMismatch);
  }
  const encoded = `=?base64?${Buffer.from("generate_llms_txt").toString("base64")}?=`;
  assert.equal((await modern("tools/call", call, { "mcp-name": encoded })).status, 200);
});

test("protocol errors use the specified codes", async () => {
  const version = await legacy("tools/list", {}, { "mcp-protocol-version": "2030-01-01" });
  assert.equal(version.status, 400);
  assert.equal(version.json.error.code, ErrorCode.UnsupportedProtocolVersion);
  assert.equal(version.json.error.data.requested, "2030-01-01");

  const parse = await post("{nope");
  assert.equal(parse.status, 400);
  assert.equal(parse.json.error.code, ErrorCode.ParseError);
  assert.equal(parse.json.id, null);

  const batch = await post([{ jsonrpc: "2.0", id: 1, method: "ping" }]);
  assert.equal(batch.json.error.code, ErrorCode.InvalidRequest);

  assert.equal((await legacy("nope")).json.error.code, ErrorCode.MethodNotFound);
  assert.equal((await modern("nope")).status, 404);
});

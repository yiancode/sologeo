import assert from "node:assert/strict";
import dns from "node:dns/promises";
import test, { type TestContext } from "node:test";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { POST } from "@/app/api/geo-audit/compare/route";
import { db } from "@/db";
import { creditBatch, geoComparisons } from "@/db/schema";
import { auth } from "@/lib/auth";
import { ToolError } from "@/lib/mcp/protocol";
import { mcpServer } from "@/lib/mcp/server";
import { auditSite } from "./index";

function mockSites(t: TestContext) {
  t.mock.method(dns, "lookup", async (host: string) => {
    if (host.endsWith(".invalid")) throw new Error("ENOTFOUND");
    return [{ address: "8.8.8.8", family: 4 }];
  });
  t.mock.method(globalThis, "fetch", async (url: URL) => {
    if (url.pathname !== "/") return new Response(null, { status: 404 });
    if (url.hostname === "down.test") return new Response("Unavailable", { status: 503 });
    if (url.hostname === "empty.test") return new Response("");
    return new Response("<h1>Site</h1>");
  });
}

// Exercise the real hold and settlement code, capturing writes at the database boundary.
function mockStorage(t: TestContext) {
  const previous = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "postgres://localhost/test";
  t.after(() => {
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
  });
  const ledger: number[] = [];
  const returns = new Map<unknown, unknown>();
  const dialect = new PgDialect();
  const tx = {
    select: () => ({
      from: () => ({
        where: () => ({
          orderBy: () => [
            { id: "first", remaining: 6 },
            { id: "second", remaining: 20 },
          ],
        }),
      }),
    }),
    update: (table: unknown) => ({
      set: ({ remaining }: { remaining?: SQL }) => ({
        where: (condition: SQL) => {
          if (table === creditBatch && remaining && ledger.length) {
            const [id] = dialect.sqlToQuery(condition).params;
            const [amount] = dialect.sqlToQuery(remaining).params;
            returns.set(id, amount);
          }
          return { returning: () => [{ balance: 11 }] };
        },
      }),
    }),
    insert: () => ({ values: ({ amount }: { amount: number }) => ledger.push(amount) }),
  };
  t.mock.method(db, "transaction", (run: (transaction: typeof tx) => unknown) => run(tx));
  const reports: unknown[] = [];
  t.mock.method(db, "insert", (table: unknown) => {
    assert.equal(table, geoComparisons);
    return { values: (row: unknown) => reports.push(row) };
  });
  return { ledger, returns, reports };
}

for (const channel of ["web", "MCP"]) {
  for (const [scenario, target, competitor, success] of [
    ["unreachable target", "target.invalid", "other.test", false],
    ["unreachable competitor", "target.test", "other.invalid", false],
    ["HTTP error", "target.test", "down.test", false],
    ["empty homepage", "empty.test", "other.test", false],
    ["success despite missing optional files", "target.test", "other.test", true],
  ] as const) {
    test(`${channel} comparison: ${scenario}`, async (t) => {
      mockSites(t);
      const { ledger, returns, reports } = mockStorage(t);
      const input = { target, competitors: ["first.test", competitor] };
      if (channel === "web") {
        t.mock.method(auth.api, "getSession", async () => ({ user: { id: "u1" } }));
        const response = await POST(
          new Request("https://app.test/api/geo-audit/compare", {
            method: "POST",
            body: JSON.stringify(input),
          })
        );
        const body = await response.json();
        assert.equal(response.status, success ? 200 : 502);
        if (success) assert.equal(body.cost, 15);
        else {
          assert.equal(body.code, "HOMEPAGE_FETCH_FAILED");
          assert.equal(body.refunded, true);
        }
      } else {
        const tool = mcpServer.tools.find((item) => item.name === "compare_sites_geo");
        assert.ok(tool);
        const result = tool.call(input, { userId: "u1" });
        if (success) assert.equal((await result).cost, 15);
        else
          await assert.rejects(
            result,
            (error) =>
              error instanceof ToolError && /homepage.*No credits were charged/i.test(error.message)
          );
      }
      assert.deepEqual(ledger, success ? [-15] : [-15, 15]);
      assert.deepEqual(Object.fromEntries(returns), success ? {} : { first: 6, second: 9 });
      assert.equal(reports.length, success ? 1 : 0);
    });
  }
}

test("standalone audits still return findings for unreachable homepages", async (t) => {
  mockSites(t);
  const audit = await auditSite("https://target.invalid");
  assert.ok(audit.issues.some((issue) => issue.message === "Homepage could not be fetched"));
});

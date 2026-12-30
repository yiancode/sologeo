import assert from "node:assert/strict";
import dns from "node:dns/promises";
import { EventEmitter } from "node:events";
import https from "node:https";
import type { TestContext } from "node:test";
import test from "node:test";
import { assertSafeUrl, safeFetch } from "./ssrf";

const publicApex = "8.8.8.8";
const publicWww = "1.1.1.1";

function mockLookup(t: TestContext, records: Record<string, string[]>) {
  t.mock.method(dns, "lookup", async (hostname: string) =>
    (records[hostname] ?? [publicApex]).map((address) => ({ address, family: 4 }))
  );
}

function responseFor(statusCode: number, headers: Record<string, string>, body: string) {
  const response = new EventEmitter() as EventEmitter & {
    headers: Record<string, string>;
    statusCode: number;
    statusMessage: string;
    destroy: (error?: Error) => void;
  };
  response.headers = headers;
  response.statusCode = statusCode;
  response.statusMessage = statusCode === 200 ? "OK" : "Redirect";
  response.destroy = () => undefined;
  queueMicrotask(() => {
    response.emit("data", Buffer.from(body));
    response.emit("end");
  });
  return response;
}

function requestFor(
  callback: (response: ReturnType<typeof responseFor>) => void,
  shouldFail: boolean
) {
  const request = new EventEmitter() as EventEmitter & {
    write: () => void;
    end: () => void;
    destroy: (error?: Error) => void;
  };
  request.write = () => undefined;
  request.end = () => {
    queueMicrotask(() => {
      if (shouldFail) {
        request.emit("error", new Error("connect ETIMEDOUT"));
        request.emit("close");
      } else {
        callback(responseFor(200, { "content-length": "2", "content-type": "text/plain" }, "ok"));
        request.emit("close");
      }
    });
  };
  request.destroy = (error) => {
    if (error)
      queueMicrotask(() => {
        request.emit("error", error);
        request.emit("close");
      });
  };
  return request;
}

test("safeFetch follows an apex redirect to its www sibling", async (t) => {
  mockLookup(t, { "example.com": [publicApex], "www.example.com": [publicWww] });
  const calls: string[] = [];
  t.mock.method(globalThis, "fetch", async (input: URL | RequestInfo) => {
    const url = String(input);
    calls.push(url);
    return url === "https://example.com/"
      ? new Response(null, { status: 308, headers: { location: "https://www.example.com/" } })
      : new Response("homepage", { status: 200 });
  });

  const response = await safeFetch("https://example.com/");
  assert.equal(response.status, 200);
  assert.deepEqual(calls, ["https://example.com/", "https://www.example.com/"]);
});

test("safeFetch falls back to a reachable same-site address after a timeout", async (t) => {
  mockLookup(t, { "example.com": [publicApex], "www.example.com": [publicWww] });
  t.mock.method(globalThis, "fetch", async () => {
    throw new DOMException("The operation timed out", "TimeoutError");
  });
  const options: Array<Record<string, unknown>> = [];
  t.mock.method(https, "request", ((
    requestOptions: Record<string, unknown>,
    callback: (response: unknown) => void
  ) => {
    options.push(requestOptions);
    return requestFor(
      callback as (response: ReturnType<typeof responseFor>) => void,
      options.length === 1
    );
  }) as unknown as typeof https.request);

  const response = await safeFetch("https://example.com/");
  assert.equal(response.status, 200);
  assert.equal(options[1].hostname, publicWww);
  assert.equal(options[1].servername, "example.com");
  assert.equal((options[1].headers as Record<string, string>).host, "example.com");
});

test("safeFetch does not use address fallback for HTTP error responses", async (t) => {
  mockLookup(t, { "example.com": [publicApex], "www.example.com": [publicWww] });
  t.mock.method(globalThis, "fetch", async () => new Response("unavailable", { status: 503 }));
  let requestCount = 0;
  t.mock.method(https, "request", (() => {
    requestCount += 1;
    return requestFor(() => undefined, true);
  }) as unknown as typeof https.request);

  const response = await safeFetch("https://example.com/");
  assert.equal(response.status, 503);
  assert.equal(requestCount, 0);
});

test("SSRF checks apply to redirect destinations and fallback DNS candidates", async (t) => {
  mockLookup(t, {
    "example.com": [publicApex],
    "www.example.com": ["127.0.0.1"],
    "private.example.com": ["10.0.0.8"],
  });
  t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(null, { status: 302, headers: { location: "http://127.0.0.1/admin" } })
  );
  await assert.rejects(() => safeFetch("https://example.com/"), /Unsafe URL|Unsafe destination/);
  await assert.rejects(() => assertSafeUrl("https://private.example.com/"), /Unsafe destination/);
  await assert.rejects(() => assertSafeUrl("http://127.0.0.1/"), /Unsafe URL/);
});

test("safeFetch rejects a private sibling address instead of connecting to it", async (t) => {
  mockLookup(t, { "example.com": [publicApex], "www.example.com": ["192.168.1.20"] });
  t.mock.method(globalThis, "fetch", async () => {
    throw new Error("connect ETIMEDOUT");
  });
  await assert.rejects(() => safeFetch("https://example.com/"), /Unsafe destination/);
});

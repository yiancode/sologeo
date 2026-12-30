import dns from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import net from "node:net";

const MAX_REDIRECTS = 4;
const MAX_RESPONSE_BYTES = 2_000_000;
const HOP_TIMEOUT_MS = 8_000;
const PRIMARY_ATTEMPT_TIMEOUT_MS = 4_000;
const FALLBACK_ATTEMPT_TIMEOUT_MS = 2_000;

function blockedIp(ip: string) {
  if (net.isIPv4(ip)) {
    const p = ip.split(".").map(Number),
      a = p[0],
      b = p[1];
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 0 && p[2] === 0) ||
      (a === 192 && b === 0 && p[2] === 2) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) ||
      a >= 224 ||
      (a === 198 && b >= 18 && b <= 19) ||
      (a === 198 && b === 51 && p[2] === 100) ||
      (a === 203 && b === 0 && p[2] === 113)
    );
  }
  if (net.isIPv6(ip)) {
    const s = ip.toLowerCase();
    if (s.startsWith("::ffff:")) return blockedIp(s.slice(7));
    return (
      s === "::1" ||
      s === "::" ||
      s.startsWith("fc") ||
      s.startsWith("fd") ||
      s.startsWith("fe8") ||
      s.startsWith("fe9") ||
      s.startsWith("fea") ||
      s.startsWith("feb") ||
      s.startsWith("2001:db8:") ||
      s.startsWith("ff")
    );
  }
  return true;
}
export async function assertSafeUrl(raw: string) {
  const u = new URL(raw);
  if (
    !["http:", "https:"].includes(u.protocol) ||
    u.username ||
    u.password ||
    !u.hostname ||
    u.hostname === "localhost" ||
    u.hostname.endsWith(".local") ||
    u.hostname.endsWith(".internal") ||
    (!u.hostname.includes(".") && !net.isIP(u.hostname)) ||
    (net.isIP(u.hostname) !== 0 && blockedIp(u.hostname))
  )
    throw new Error("Unsafe URL");
  await safeAddresses(u.hostname);
  return u;
}

async function safeAddresses(hostname: string): Promise<string[]> {
  const ips = await dns.lookup(hostname, { all: true });
  if (!ips.length || ips.some((x) => blockedIp(x.address))) throw new Error("Unsafe destination");
  return [...new Set(ips.map((x) => x.address))];
}

function siblingHostnames(hostname: string): string[] {
  if (net.isIP(hostname) !== 0) return [];
  const normalized = hostname.toLowerCase().replace(/\.$/, "");
  if (normalized.startsWith("www.") && normalized.length > 4) return [normalized.slice(4)];
  return [`www.${normalized}`];
}

async function fallbackAddresses(hostname: string, primary: string[]): Promise<string[]> {
  const addresses = [...primary];
  for (const sibling of siblingHostnames(hostname)) {
    try {
      addresses.push(...(await safeAddresses(sibling)));
    } catch (error) {
      if (error instanceof Error && error.message === "Unsafe destination") throw error;
      // A missing sibling is only an optional source of candidates. The
      // original host remains the authority used for TLS and the Host header.
    }
  }
  return [...new Set(addresses)];
}

function hostHeader(url: URL) {
  const defaultPort = url.protocol === "https:" ? "443" : "80";
  return url.port && url.port !== defaultPort ? `${url.hostname}:${url.port}` : url.hostname;
}

function requestBody(body: BodyInit | null | undefined): string | Uint8Array | undefined {
  if (body == null) return undefined;
  if (typeof body === "string" || body instanceof Uint8Array) return body;
  if (body instanceof ArrayBuffer) return new Uint8Array(body);
  return undefined;
}

async function requestAtAddress(
  url: URL,
  address: string,
  init: RequestInit | undefined,
  timeoutMs: number
): Promise<Response> {
  if (!net.isIP(address) || blockedIp(address)) throw new Error("Unsafe destination");
  const transport = url.protocol === "https:" ? https : http;
  const headers = new Headers(init?.headers);
  headers.set("host", hostHeader(url));
  const requestHeaders: Record<string, string> = {};
  headers.forEach((value, key) => {
    requestHeaders[key] = value;
  });
  const body = requestBody(init?.body);

  return new Promise((resolve, reject) => {
    const request = transport.request(
      {
        hostname: address,
        port: url.port || (url.protocol === "https:" ? 443 : 80),
        path: `${url.pathname}${url.search}`,
        method: init?.method || "GET",
        headers: requestHeaders,
        ...(url.protocol === "https:" ? { servername: url.hostname } : {}),
      },
      (response) => {
        const contentLength = Number(response.headers["content-length"] || 0);
        if (contentLength > MAX_RESPONSE_BYTES) {
          response.destroy();
          reject(new Error("Response too large"));
          return;
        }
        const chunks: Buffer[] = [];
        let total = 0;
        response.on("data", (chunk: Buffer | string) => {
          const value = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          total += value.byteLength;
          if (total > MAX_RESPONSE_BYTES) {
            response.destroy(new Error("Response too large"));
            return;
          }
          chunks.push(value);
        });
        response.on("end", () => {
          const responseHeaders = new Headers();
          for (const [key, value] of Object.entries(response.headers)) {
            if (value !== undefined)
              responseHeaders.set(key, Array.isArray(value) ? value.join(", ") : value);
          }
          resolve(
            new Response(Buffer.concat(chunks), {
              status: response.statusCode || 0,
              statusText: response.statusMessage,
              headers: responseHeaders,
            })
          );
        });
        response.on("error", reject);
      }
    );
    const timer = setTimeout(() => request.destroy(new Error("Request timed out")), timeoutMs);
    const abort = () => request.destroy(new Error("Request aborted"));
    if (init?.signal) {
      if (init.signal.aborted) abort();
      else init.signal.addEventListener("abort", abort, { once: true });
    }
    request.once("close", () => {
      clearTimeout(timer);
      init?.signal?.removeEventListener("abort", abort);
    });
    request.once("error", reject);
    if (body !== undefined) request.write(body);
    request.end();
  });
}

function canRetryNetworkError(error: unknown, signal: AbortSignal | null | undefined) {
  return !signal?.aborted && error instanceof Error;
}

async function fetchWithFallback(
  url: URL,
  init: RequestInit | undefined,
  primaryAddresses: string[],
  deadline: number
): Promise<Response> {
  try {
    const controller = new AbortController();
    const remaining = Math.max(1, deadline - Date.now());
    const timer = setTimeout(
      () => controller.abort(),
      Math.min(PRIMARY_ATTEMPT_TIMEOUT_MS, remaining)
    );
    const abort = () => controller.abort();
    if (init?.signal) {
      if (init.signal.aborted) controller.abort();
      else init.signal.addEventListener("abort", abort, { once: true });
    }
    try {
      return await fetch(url, { ...init, redirect: "manual", signal: controller.signal });
    } finally {
      clearTimeout(timer);
      init?.signal?.removeEventListener("abort", abort);
    }
  } catch (error) {
    if (!canRetryNetworkError(error, init?.signal)) throw error;
    const candidates = await fallbackAddresses(url.hostname, primaryAddresses);
    for (const address of candidates) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) break;
      try {
        return await requestAtAddress(
          url,
          address,
          init,
          Math.min(FALLBACK_ATTEMPT_TIMEOUT_MS, remaining)
        );
      } catch {
        // Try the next safe address while the hop deadline remains.
      }
    }
    throw error;
  }
}

export async function safeFetch(raw: string, init?: RequestInit) {
  let url = await assertSafeUrl(raw);
  for (let i = 0; i < MAX_REDIRECTS; i++) {
    const deadline = Date.now() + HOP_TIMEOUT_MS;
    const addresses = await safeAddresses(url.hostname);
    const r = await fetchWithFallback(url, init, addresses, deadline);
    if (r.status >= 300 && r.status < 400) {
      const l = r.headers.get("location");
      if (!l) return r;
      url = await assertSafeUrl(new URL(l, url).toString());
      continue;
    }
    const n = Number(r.headers.get("content-length") || 0);
    if (n > MAX_RESPONSE_BYTES) throw new Error("Response too large");
    return r;
  }
  throw new Error("Too many redirects");
}

/** Read a response with a hard byte cap, including chunked responses. */
export async function readSafeText(response: Response, maxBytes = 2_000_000): Promise<string> {
  const declared = Number(response.headers.get("content-length") || 0);
  if (declared > maxBytes) throw new Error("Response too large");
  const reader = response.body?.getReader();
  if (!reader) return (await response.text()).slice(0, maxBytes);
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const part = await reader.read();
    if (part.done) break;
    total += part.value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error("Response too large");
    }
    chunks.push(part.value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

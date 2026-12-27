import dns from "node:dns/promises";
import net from "node:net";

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
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) ||
      a >= 224 ||
      (a === 198 && b >= 18 && b <= 19)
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
  const ips = await dns.lookup(u.hostname, { all: true });
  if (!ips.length || ips.some((x) => blockedIp(x.address))) throw new Error("Unsafe destination");
  return u;
}
export async function safeFetch(raw: string, init?: RequestInit) {
  let url = await assertSafeUrl(raw);
  for (let i = 0; i < 4; i++) {
    const c = new AbortController(),
      t = setTimeout(() => c.abort(), 8000);
    try {
      const r = await fetch(url, { ...init, redirect: "manual", signal: c.signal });
      if (r.status >= 300 && r.status < 400) {
        const l = r.headers.get("location");
        if (!l) return r;
        url = await assertSafeUrl(new URL(l, url).toString());
        continue;
      }
      const n = Number(r.headers.get("content-length") || 0);
      if (n > 2_000_000) throw new Error("Response too large");
      return r;
    } finally {
      clearTimeout(t);
    }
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

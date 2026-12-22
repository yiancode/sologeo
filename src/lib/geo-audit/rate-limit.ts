import { checkRateLimit, rateLimitHeaders } from "@/lib/rate-limit";

export const GEO_AUDIT_RATE_LIMIT = { maxRequests: 20, windowSeconds: 600 } as const;

export function getClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const raw = forwarded || headers.get("x-real-ip")?.trim() || "unknown";
  return /^[a-fA-F0-9:.]+$/.test(raw) ? raw : "unknown";
}

export async function checkGeoAuditRateLimit(headers: Headers) {
  const result = await checkRateLimit(`geo-audit:${getClientIp(headers)}`, GEO_AUDIT_RATE_LIMIT);
  return { result, headers: rateLimitHeaders(result, GEO_AUDIT_RATE_LIMIT.maxRequests) };
}

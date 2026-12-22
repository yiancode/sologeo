import { z } from "zod";
import { auditSite } from "@/lib/geo-audit";
import { checkGeoAuditRateLimit } from "@/lib/geo-audit/rate-limit";
export async function POST(request: Request) {
  const limit = await checkGeoAuditRateLimit(request.headers);
  if (!limit.result.success)
    return Response.json(
      { error: "Too many audit requests. Please try again later." },
      { status: 429, headers: limit.headers }
    );
  try {
    const body = await request.json();
    const parsed = z.object({ url: z.string().url() }).parse(body);
    return Response.json(await auditSite(parsed.url), { headers: limit.headers });
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : "Invalid request" },
      { status: 400, headers: limit.headers }
    );
  }
}

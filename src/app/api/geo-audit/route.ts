import { z } from "zod";
import { auth } from "@/lib/auth";
import { auditSite } from "@/lib/geo-audit";
import { checkGeoAuditRateLimit } from "@/lib/geo-audit/rate-limit";
import { normalizeDomain, saveGeoAuditReport } from "@/lib/geo-audit/reports";

const normalizeAuditInput = (value: unknown) => {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
};

export async function POST(request: Request) {
  const limit = await checkGeoAuditRateLimit(request.headers);
  if (!limit.result.success)
    return Response.json(
      { error: "Too many audit requests. Please try again later." },
      { status: 429, headers: limit.headers }
    );
  try {
    const body = await request.json();
    const parsed = z
      .object({ url: z.preprocess(normalizeAuditInput, z.string().url()) })
      .parse(body);
    const result = await auditSite(parsed.url);
    const session = await auth.api.getSession({ headers: request.headers });
    const domain = normalizeDomain(parsed.url);
    const saved = await saveGeoAuditReport(result, session?.user.id);
    const patches = session
      ? result.patches
      : (() => {
          const category = result.issues[0]?.category;
          const key =
            category === "llms"
              ? "llms"
              : category === "structuredData"
                ? "jsonLd"
                : category === "metadata"
                  ? "metadata"
                  : "robots";
          return { [key]: result.patches[key] };
        })();
    return Response.json(
      {
        ...result,
        patches,
        domain,
        reportId: saved?.id ?? null,
        reportUrl: domain ? `/reports/${encodeURIComponent(domain)}` : null,
        previousScore: saved?.previousScore ?? null,
        scoreDelta: saved?.delta ?? null,
        persisted: Boolean(saved),
      },
      { headers: limit.headers }
    );
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : "Invalid request" },
      { status: 400, headers: limit.headers }
    );
  }
}

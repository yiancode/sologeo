import { getLatestDomainReport, normalizeDomain } from "@/lib/geo-audit/reports";
export async function GET(_request: Request, { params }: { params: Promise<{ domain: string }> }) {
  const { domain: raw } = await params;
  const domain = normalizeDomain(decodeURIComponent(raw));
  if (!domain) return Response.json({ error: "Invalid domain" }, { status: 400 });
  const report = await getLatestDomainReport(domain, 10);
  if (!report) return Response.json({ error: "Report not found" }, { status: 404 });
  return Response.json(report, {
    headers: { "Cache-Control": "public, max-age=60, s-maxage=300" },
  });
}

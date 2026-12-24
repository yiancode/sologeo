import { ImageResponse } from "next/og";
import type { AuditIssue } from "@/lib/geo-audit";
import {
  categories,
  getLatestDomainReport,
  normalizeDomain,
  storedScores,
} from "@/lib/geo-audit/reports";

const mint = "#62f2c4";
const labels = {
  crawlability: "Crawlability",
  llms: "llms.txt",
  structuredData: "Structured data",
  metadata: "Metadata",
};

export async function GET(request: Request) {
  const domain = normalizeDomain(new URL(request.url).searchParams.get("domain") ?? "");
  const latest = domain ? (await getLatestDomainReport(domain, 1))?.latest : null;
  const issues = (latest?.checks ?? []) as AuditIssue[];
  const scores = storedScores(issues);
  const color = latest?.grade === "A" ? mint : latest?.grade === "F" ? "#fca5a5" : "#fcd34d";
  const name =
    domain && domain.length > 46 ? `${domain.slice(0, 25)}...${domain.slice(-18)}` : domain;
  // Keep both locales in ASCII for the bundled OG font.
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        padding: "54px 72px",
        backgroundColor: "#071b19",
        backgroundImage:
          "linear-gradient(to right, #10312b 1px, transparent 1px), linear-gradient(to bottom, #10312b 1px, transparent 1px)",
        backgroundSize: "48px 48px",
        color: "#edfff9",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          color: mint,
          fontSize: 32,
          fontWeight: 700,
        }}
      >
        SoloGEO<span style={{ fontSize: 24 }}>geo.ai80.vip</span>
      </div>
      <div style={{ display: "flex", marginTop: 50, fontSize: 20, letterSpacing: 4, color: mint }}>
        PUBLIC GEO REPORT
      </div>
      <div
        style={{
          display: "flex",
          fontSize: Math.min(72, Math.floor(1040 / (name?.length || 1))),
          fontWeight: 700,
          marginTop: 12,
        }}
      >
        {name}
      </div>
      {latest ? (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginTop: 36,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div
              style={{ display: "flex", alignItems: "baseline", fontSize: 150, fontWeight: 700 }}
            >
              {latest.score}
              <span style={{ fontSize: 44, color: mint }}>/100</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", fontSize: 26 }}>
              <span
                style={{
                  backgroundColor: color,
                  color: "#081613",
                  borderRadius: 10,
                  padding: "10px 20px",
                  marginRight: 24,
                }}
              >
                Grade {latest.grade}
              </span>
              {issues.length} {issues.length === 1 ? "issue" : "issues"} found
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", width: 460 }}>
            {categories.map(([key, max]) => (
              <div key={key} style={{ display: "flex", flexDirection: "column", marginTop: 18 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 24 }}>
                  {labels[key]}
                  <span>
                    {scores[key]}/{max}
                  </span>
                </div>
                <div
                  style={{
                    display: "flex",
                    height: 9,
                    borderRadius: 5,
                    backgroundColor: "#205047",
                    marginTop: 9,
                  }}
                >
                  <div
                    style={{
                      width: `${(100 * scores[key]) / max}%`,
                      backgroundColor: mint,
                      borderRadius: 5,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", marginTop: 80, fontSize: 48, color: mint }}>
          No public report yet
        </div>
      )}
    </div>,
    {
      width: 1200,
      height: 630,
      headers: {
        "Cache-Control": latest
          ? "public, max-age=60, s-maxage=600, stale-while-revalidate=3600"
          : "public, max-age=30",
      },
    }
  );
}

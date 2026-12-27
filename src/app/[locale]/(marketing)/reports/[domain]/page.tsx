import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import ReportActions from "@/components/geo-audit/report-actions";
import Share from "@/components/geo-audit/share";
import { Diagnostics, Findings, Summary } from "@/components/geo-audit/summary";
import { siteConfig } from "@/config/site.config";
import { Link } from "@/i18n/navigation";
import { auth } from "@/lib/auth";
import type { AuditIssue } from "@/lib/geo-audit";
import { getLatestDomainReport, getReportPath, normalizeDomain } from "@/lib/geo-audit/reports";
import { reportChecks, storedScores } from "@/lib/geo-audit/scoring";
import { formatReportTime } from "@/lib/geo-audit/time";
import { localizedAlternates } from "@/lib/seo";
export const dynamic = "force-dynamic";
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; domain: string }>;
}) {
  const { locale, domain } = await params;
  const t = await getTranslations({ locale, namespace: "audit" });
  const normalized = normalizeDomain(domain);
  const report = normalized ? await getLatestDomainReport(normalized) : null;
  if (!report || !normalized)
    return { title: t("reportTitle"), robots: { index: false, follow: false } };
  const imageUrl = new URL("/api/og/report", siteConfig.url);
  imageUrl.search = new URLSearchParams({
    domain: normalized,
    locale,
    v: String(report.latest.createdAt.getTime()),
  }).toString();
  const images = [
    {
      url: imageUrl.href,
      width: 1200,
      height: 630,
      alt: t("reportDescription", { domain: normalized, score: report.latest.score }),
    },
  ];
  const path = getReportPath(normalized, locale);
  return {
    title: `${normalized} ${t("reportTitle")}`,
    description: t("reportDescription", { domain: normalized, score: report.latest.score }),
    alternates: localizedAlternates(path, locale),
    openGraph: { images },
    twitter: { card: "summary_large_image" as const, images },
    robots: { index: true, follow: true },
  };
}
export default async function ReportPage({
  params,
}: {
  params: Promise<{ locale: string; domain: string }>;
}) {
  const { locale, domain } = await params;
  const t = await getTranslations({ locale, namespace: "audit" });
  const normalized = normalizeDomain(domain);
  const report = normalized ? await getLatestDomainReport(normalized) : null;
  if (!normalized) notFound();
  if (!report)
    return (
      <main className="site-width py-24">
        <section className="geo-report mx-auto max-w-2xl space-y-6 text-center">
          <p className="font-mono text-primary">{t("public")}</p>
          <h1 className="break-words text-3xl font-bold">{t("empty", { domain: normalized })}</h1>
          <Link
            className="inline-flex rounded-lg bg-primary px-5 py-3 font-semibold text-primary-foreground"
            href={`/audit?url=${normalized}`}
          >
            {t("run")}
          </Link>
        </section>
      </main>
    );
  const checkData = reportChecks(report.latest.checks);
  const issues = checkData.issues as AuditIssue[];
  const safeDomain = normalized;
  const { latest, history } = report;
  const session = await auth.api.getSession({ headers: await headers() });
  const storedPatches = latest.patches as Record<string, unknown>;
  const patches = session
    ? storedPatches
    : (() => {
        const category = issues[0]?.category;
        const key =
          category === "llms"
            ? "llms"
            : category === "structuredData"
              ? "jsonLd"
              : category === "metadata"
                ? "metadata"
                : "robots";
        return { [key]: storedPatches[key] };
      })();
  return (
    <main className="site-width py-16 space-y-8">
      <header>
        <p className="font-mono text-sm uppercase tracking-widest text-primary">{t("public")}</p>
        <h1 className="my-3 break-all text-4xl md:text-6xl font-bold">{safeDomain}</h1>
        <a
          className="break-all text-primary underline text-sm"
          href={latest.url}
          target="_blank"
          rel="noreferrer"
        >
          {latest.url}
        </a>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("audited", {
            date: formatReportTime(latest.createdAt, locale),
          })}
        </p>
      </header>
      <Share domain={safeDomain} score={latest.score} publicPage />
      <Summary score={latest.score} breakdown={checkData.breakdown ?? storedScores(issues)}>
        {report.delta !== null && (
          <p className="text-sm">
            {t("previous")} {report.previousScore} → {latest.score} ({report.delta > 0 ? "+" : ""}
            {report.delta})
          </p>
        )}
      </Summary>
      <Findings issues={issues} />
      <Diagnostics
        crawler={checkData.crawler}
        jsonLd={checkData.jsonLd}
        visibility={checkData.visibility}
      />
      <ReportActions patches={patches} url={latest.url} />
      <section>
        <h2 className="text-xl font-semibold mb-3">{t("history")}</h2>
        <ul className="space-y-2">
          {history.map((h, i) => (
            <li className="rounded-xl border bg-card p-3" key={h.id}>
              {formatReportTime(h.createdAt, locale)} · {h.score}/100 · {h.grade}
              {history[i + 1] &&
                ` (${h.score - history[i + 1].score > 0 ? "+" : ""}${h.score - history[i + 1].score})`}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import ReportActions from "@/components/geo-audit/report-actions";
import { Link } from "@/i18n/navigation";
import { getLatestDomainReport, getReportPath, normalizeDomain } from "@/lib/geo-audit/reports";
import { localizedAlternates } from "@/lib/seo";
export const dynamic = "force-dynamic";
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; domain: string }>;
}) {
  const { locale, domain } = await params;
  const t = await getTranslations({ locale, namespace: "audit" });
  const normalized = normalizeDomain(decodeURIComponent(domain));
  const report = normalized ? await getLatestDomainReport(normalized) : null;
  if (!report || !normalized)
    return { title: t("reportTitle"), robots: { index: false, follow: false } };
  const path = getReportPath(normalized, locale);
  return {
    title: `${normalized} ${t("reportTitle")}`,
    description: t("reportDescription", { domain: normalized, score: report.latest.score }),
    alternates: localizedAlternates(path, locale),
    openGraph: { images: ["/og.png"] },
    twitter: { images: ["/og.png"] },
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
  const normalized = normalizeDomain(decodeURIComponent(domain));
  const report = normalized ? await getLatestDomainReport(normalized) : null;
  if (!report || !normalized) notFound();
  const safeDomain = normalized;
  const { latest, history } = report;
  return (
    <main className="site-width py-16 space-y-8">
      <header>
        <p className="text-sm text-muted-foreground">{t("reportTitle")}</p>
        <h1 className="break-all text-4xl font-bold">{safeDomain}</h1>
        <a
          className="break-all text-primary underline text-sm"
          href={latest.url}
          target="_blank"
          rel="noreferrer"
        >
          {latest.url}
        </a>
      </header>
      <section className="geo-report flex flex-wrap gap-4 items-center">
        <div className="geo-ring w-40">
          <b>{latest.score}</b>
          <span className="text-lg">/100</span>
        </div>
        <span
          data-grade={latest.grade}
          className="geo-grade rounded-lg border bg-muted px-3 py-2 font-mono text-primary"
        >
          {t("grade", { grade: latest.grade })}
        </span>
        {report.delta !== null && (
          <span>
            {report.previousScore} → {latest.score} ({report.delta > 0 ? "+" : ""}
            {report.delta})
          </span>
        )}
      </section>
      <p className="text-sm text-muted-foreground">
        {new Date(latest.createdAt).toLocaleString(locale, {
          timeZone: "UTC",
          timeZoneName: "short",
        })}
      </p>
      <ReportActions patches={latest.patches as Record<string, unknown>} />
      <section>
        <h2 className="text-xl font-semibold mb-3">{t("checks")}</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {(latest.checks as { category?: string; status?: string; message?: string }[]).map(
            (c) => (
              <div
                className="rounded-xl border bg-card p-4"
                key={`${c.category ?? ""}-${c.status ?? ""}-${c.message ?? ""}`}
              >
                <b className="font-mono text-primary">{c.category || t("check")}</b>
                <p>{c.status}</p>
                <p className="text-sm text-muted-foreground">{c.message}</p>
              </div>
            )
          )}
        </div>
      </section>
      <section>
        <h2 className="text-xl font-semibold mb-3">{t("history")}</h2>
        <ul className="space-y-2">
          {history.map((h, i) => (
            <li className="rounded-xl border bg-card p-3" key={h.id}>
              {new Date(h.createdAt).toUTCString()} · {h.score}/100 · {h.grade}
              {history[i + 1] &&
                ` (${h.score - history[i + 1].score > 0 ? "+" : ""}${h.score - history[i + 1].score})`}
            </li>
          ))}
        </ul>
      </section>
      <Link
        href={`/audit?url=https://${safeDomain}`}
        className="inline-flex rounded-lg bg-primary px-5 py-3 font-semibold text-primary-foreground hover:bg-primary/90"
      >
        {t("reaudit")}
      </Link>
    </main>
  );
}

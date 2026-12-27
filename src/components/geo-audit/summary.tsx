import { useTranslations } from "next-intl";
import type { AuditIssue } from "@/lib/geo-audit";
import type { JsonLdAnalysis } from "@/lib/geo-audit/jsonld";
import { type CrawlerBreakdown, GEO_BOTS, type GeoBot } from "@/lib/geo-audit/robots";
import { categories, scoreToGrade } from "@/lib/geo-audit/scoring";
import type { HtmlVisibilityAnalysis } from "@/lib/geo-audit/visibility";

export function Summary({
  score,
  breakdown,
  children,
}: {
  score: number;
  breakdown?: Record<string, number>;
  children?: React.ReactNode;
}) {
  const t = useTranslations("audit");
  const grade = scoreToGrade(score);
  return (
    <section className="geo-report flex flex-wrap items-center gap-6">
      <div className="geo-ring w-40">
        <b>{score}</b>
        <span>/100</span>
      </div>
      <div className="space-y-3">
        <span
          data-grade={grade}
          className="geo-grade inline-block rounded-lg border bg-muted px-3 py-2 font-mono font-semibold text-primary"
        >
          {t("grade", { grade })}
        </span>
        {children}
      </div>
      {breakdown && (
        <div className="flex-1 basis-72 space-y-3">
          {categories.map(([key, max]) => (
            <div key={key}>
              <div className="flex justify-between text-sm mb-1">
                <span>{t(key)}</span>
                <span className="font-mono">
                  {breakdown[key]}/{max}
                </span>
              </div>
              <div className="h-2 rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${(100 * breakdown[key]) / max}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
export function Findings({ issues }: { issues: AuditIssue[] }) {
  const t = useTranslations("audit");
  return (
    <section>
      <h2 className="mb-3 text-xl font-semibold">{t("checks")}</h2>
      {!issues.length && <p>{t("clear")}</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {issues.map((item) => {
          const category = categories.find(([key]) => key === item.category);
          return (
            <div key={item.category + item.message} className="rounded-xl border bg-card p-4">
              <div className="flex justify-between text-primary font-semibold">
                {category ? t(category[0]) : item.category}
                <span className="font-mono">−{item.deduction}</span>
              </div>
              <p className="mt-2 text-sm">{item.message}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function Diagnostics({
  crawler,
  jsonLd,
  visibility,
}: {
  crawler?: CrawlerBreakdown;
  jsonLd?: JsonLdAnalysis;
  visibility?: HtmlVisibilityAnalysis;
}) {
  const t = useTranslations("audit");
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">{t("diagnostics")}</h2>
      <div className="rounded-xl border bg-card p-4">
        <h3 className="mb-3 font-semibold">{t("crawlerMatrix")}</h3>
        {!crawler ? (
          <p className="text-sm text-muted-foreground">{t("notRecorded")}</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {([...GEO_BOTS, "*"] as Array<GeoBot | "*">).map((bot) => {
              const result = bot === "*" ? crawler.fallback : crawler.bots[bot];
              return (
                <div
                  className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm"
                  key={bot}
                >
                  <span className="font-mono">{bot === "*" ? "User-agent: *" : bot}</span>
                  <span className="font-semibold text-primary">
                    {t(`botStatus.${result.status}`)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border bg-card p-4">
          <h3 className="mb-2 font-semibold">{t("jsonLdDetails")}</h3>
          {!jsonLd ? (
            <p className="text-sm text-muted-foreground">{t("notRecorded")}</p>
          ) : (
            <div className="space-y-1 text-sm">
              <p>
                {t("jsonLdBlocks", { valid: jsonLd.validBlocks, invalid: jsonLd.invalidBlocks })}
              </p>
              <p>
                {t("jsonLdTypes", {
                  types: jsonLd.types.length ? jsonLd.types.join(", ") : t("none"),
                })}
              </p>
              {jsonLd.missingTypes.length > 0 && (
                <p className="text-muted-foreground">
                  {t("jsonLdMissing", { types: jsonLd.missingTypes.join(", ") })}
                </p>
              )}
            </div>
          )}
        </div>
        <div className="rounded-xl border bg-card p-4">
          <h3 className="mb-2 font-semibold">{t("visibilityDetails")}</h3>
          {!visibility ? (
            <p className="text-sm text-muted-foreground">{t("notRecorded")}</p>
          ) : (
            <div className="space-y-1 text-sm">
              <p>{t("visibleText", { count: visibility.textLength })}</p>
              <p>{t("headingCounts", { h1: visibility.h1Count, h2: visibility.h2Count })}</p>
              <p>{visibility.csrShell ? t("csrShell") : t("ssrContent")}</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

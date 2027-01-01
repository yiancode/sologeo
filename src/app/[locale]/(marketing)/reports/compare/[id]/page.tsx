import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { db } from "@/db";
import { geoComparisons } from "@/db/schema";
import type { ComparisonGap, GeoComparison } from "@/lib/geo-audit/compare";
import { formatJsonLdTypes } from "@/lib/geo-audit/jsonld";

type CompareView = GeoComparison & { id: string };
function gapText(
  gap: ComparisonGap | string,
  t: (key: string, values?: Record<string, string | number>) => string
) {
  if (typeof gap === "string") {
    const dimension = gap.match(/^(crawlability|llms|structuredData|metadata):/)?.[1];
    const values = gap.match(/competitors reach (\d+), your site reaches (\d+)/);
    if (dimension && values)
      return t("gapDimensionHigher", {
        dimension: t(dimension),
        best: Number(values[1]),
        target: Number(values[2]),
      });
    if (/crawler matrix/i.test(gap)) return t("gapCrawlerMatrix");
    if (/JSON-LD/i.test(gap)) return t("gapJsonLdTypes");
    if (/SSR visibility/i.test(gap)) return t("gapSsrVisibility");
    return t("legacyGap");
  }
  switch (gap.code) {
    case "dimensionHigher":
      return t("gapDimensionHigher", {
        dimension: t(gap.params.dimension),
        best: gap.params.best,
        target: gap.params.target,
      });
    case "crawlerMatrix":
      return t("gapCrawlerMatrix");
    case "jsonLdTypes":
      return t("gapJsonLdTypes");
    case "ssrVisibility":
      return t("gapSsrVisibility");
  }
}
export const dynamic = "force-dynamic";
export default async function CompareReportPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const t = await getTranslations({ locale, namespace: "audit" });
  let data: CompareView | null = null;
  if (process.env.DATABASE_URL) {
    const [row] = await db
      .select({ result: geoComparisons.result })
      .from(geoComparisons)
      .where(eq(geoComparisons.id, id))
      .limit(1);
    if (row?.result) data = row.result as CompareView;
  }
  if (!data?.target) notFound();
  return (
    <main className="site-width space-y-8 py-16">
      <header>
        <p className="font-mono text-sm uppercase tracking-widest text-primary">
          {t("comparisonPublic")}
        </p>
        <h1 className="mt-3 break-all text-4xl font-bold">{data.target.url}</h1>
      </header>
      <section className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border bg-card p-5">
          <p className="text-sm text-muted-foreground">{t("yourScore")}</p>
          <p className="mt-2 text-4xl font-bold text-primary">{data.target.score}/100</p>
        </div>
        {data.competitors.map((item) => (
          <div className="rounded-xl border bg-card p-5" key={item.url}>
            <p className="break-all text-sm font-semibold">{item.url}</p>
            <p className="mt-2 text-4xl font-bold">{item.score}/100</p>
          </div>
        ))}
      </section>
      <section className="rounded-xl border bg-card p-5">
        <h2 className="mb-4 text-xl font-semibold">{t("comparisonDimensions")}</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                <th className="p-2">{t("dimension")}</th>
                <th className="p-2">{data.target.url}</th>
                {data.competitors.map((item) => (
                  <th className="p-2" key={item.url}>
                    {item.url}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.dimensions.map((d) => (
                <tr className="border-t" key={d.key}>
                  <td className="p-2">{t(d.key)}</td>
                  <td className="p-2">{d.target}</td>
                  {d.competitors.map((value, index) => (
                    <td className="p-2" key={`${d.key}-${index}`}>
                      {value}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="rounded-xl border bg-card p-5">
        <h2 className="mb-4 text-xl font-semibold">{t("comparisonSignals")}</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                <th className="p-2">{t("comparisonSignal")}</th>
                {[data.target, ...data.competitors].map((audit) => (
                  <th className="p-2" key={audit.url}>
                    {audit.url}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="border-t">
                <td className="p-2">{t("crawlerMatrix")}</td>
                {[data.target, ...data.competitors].map((audit) => (
                  <td className="p-2" key={audit.url}>
                    {Object.entries(audit.crawler?.bots ?? {})
                      .map(([bot, item]) => `${bot}: ${t(`botStatus.${item.status}`)}`)
                      .join(", ") || t("notRecorded")}
                  </td>
                ))}
              </tr>
              <tr className="border-t">
                <td className="p-2">{t("jsonLdDetails")}</td>
                {[data.target, ...data.competitors].map((audit) => (
                  <td className="p-2" key={audit.url}>
                    {formatJsonLdTypes(t, audit.jsonLd?.types)}
                  </td>
                ))}
              </tr>
              <tr className="border-t">
                <td className="p-2">{t("visibilityDetails")}</td>
                {[data.target, ...data.competitors].map((audit) => (
                  <td className="p-2" key={audit.url}>
                    {audit.visibility
                      ? t("visibleText", { count: audit.visibility.textLength })
                      : t("notRecorded")}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </section>
      <section className="rounded-xl border border-primary bg-muted p-5">
        <h2 className="mb-3 text-xl font-semibold">{t("competitorGaps")}</h2>
        {data.gaps.length ? (
          <ul className="list-disc space-y-2 pl-5">
            {data.gaps.map((gap, index) => (
              <li key={typeof gap === "string" ? gap : `${gap.code}-${index}`}>
                {gapText(gap, t)}
              </li>
            ))}
          </ul>
        ) : (
          <p>{t("noGaps")}</p>
        )}
      </section>
    </main>
  );
}

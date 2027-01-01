"use client";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Link } from "@/i18n/navigation";

type ScanView = {
  pages: Array<{ url: string; score: number; issues: unknown[] }>;
  averageScore: number;
  worstPages: Array<{ url: string; score: number; issues: unknown[] }>;
  topIssues: Array<{ category: string; message: string; count: number; deduction: number }>;
};
type CompareView = { id: string; shareUrl: string; gaps: string[] };
export default function ProFeatures({ url }: { url: string }) {
  const t = useTranslations("audit");
  const [scan, setScan] = useState<ScanView>();
  const [comparison, setComparison] = useState<CompareView>();
  const [competitors, setCompetitors] = useState([{ id: crypto.randomUUID(), value: "" }]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  async function run(path: string, body: unknown) {
    setBusy(path);
    setError("");
    try {
      const r = await fetch(path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await r.json();
      if (!r.ok) {
        const code = typeof data.code === "string" ? data.code : data.error;
        const message =
          code === "UNAUTHORIZED"
            ? t("unauthorizedError")
            : code === "INSUFFICIENT_CREDITS"
              ? t("insufficientCreditsError")
              : code === "CREDIT_SERVICE_UNAVAILABLE"
                ? t("creditServiceUnavailableError")
                : code === "HOMEPAGE_FETCH_FAILED"
                  ? t("homepageFetchError")
                  : t("featureFailed");
        const error = new Error(message);
        error.name = code || "FeatureError";
        throw error;
      }
      if (path.endsWith("deep-scan")) setScan(data as ScanView);
      else setComparison(data as CompareView);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("featureFailed"));
    } finally {
      setBusy("");
    }
  }
  const needsAccess =
    /unauthorized|insufficient credits/i.test(error) ||
    error === t("unauthorizedError") ||
    error === t("insufficientCreditsError");
  return (
    <section className="space-y-6 rounded-xl border border-primary/50 bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">{t("deepScan")}</h2>
          <p className="text-sm text-muted-foreground">{t("deepScanCost")}</p>
        </div>
        <button
          type="button"
          className="rounded-md bg-primary px-4 py-2 text-primary-foreground"
          disabled={!!busy}
          onClick={() => void run("/api/geo-audit/deep-scan", { url })}
        >
          {busy ? "…" : t("startDeepScan")}
        </button>
      </div>
      {scan?.pages && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                <th className="p-2">{t("page")}</th>
                <th className="p-2">{t("score")}</th>
                <th className="p-2">{t("issues")}</th>
              </tr>
            </thead>
            <tbody>
              {scan.pages.map((page) => (
                <tr className="border-t" key={page.url}>
                  <td className="max-w-md truncate p-2">{page.url}</td>
                  <td className="p-2 font-mono">{page.score}</td>
                  <td className="p-2">{page.issues.length}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-sm">{t("averageScore", { score: scan.averageScore })}</p>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <div>
              <h3 className="font-semibold">{t("worstPages")}</h3>
              <ul className="mt-2 space-y-1 text-sm">
                {scan.worstPages.map((page) => (
                  <li key={page.url} className="flex justify-between gap-3">
                    <span className="truncate">{page.url}</span>
                    <span className="font-mono">{page.score}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="font-semibold">{t("topIssues")}</h3>
              <ul className="mt-2 space-y-1 text-sm">
                {scan.topIssues.map((issue) => (
                  <li key={`${issue.category}:${issue.message}`}>
                    <span className="font-medium">{issue.count}×</span> {issue.message}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
      <div className="border-t pt-5">
        <h2 className="text-xl font-semibold">{t("compareTitle")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("compareCost")}</p>
        <div className="mt-3 space-y-2">
          {competitors.map((competitor, index) => (
            <input
              key={competitor.id}
              aria-label={t("competitorPlaceholder")}
              className="block w-full rounded-md border bg-card px-3 py-2"
              placeholder={t("competitorPlaceholder")}
              value={competitor.value}
              onChange={(e) =>
                setCompetitors((current) =>
                  current.map((item, itemIndex) =>
                    itemIndex === index ? { ...item, value: e.target.value } : item
                  )
                )
              }
            />
          ))}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded-md border px-3 py-2 text-sm"
              disabled={competitors.length >= 3}
              onClick={() =>
                setCompetitors((current) => [...current, { id: crypto.randomUUID(), value: "" }])
              }
            >
              {t("addCompetitor")}
            </button>
            <button
              type="button"
              className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground"
              disabled={!!busy || !competitors.some((item) => item.value.trim())}
              onClick={() =>
                void run("/api/geo-audit/compare", {
                  target: url,
                  competitors: competitors.map((item) => item.value).filter(Boolean),
                })
              }
            >
              {t("compareNow")}
            </button>
          </div>
        </div>
      </div>
      {comparison && (
        <div className="rounded-lg border bg-muted p-3 text-sm">
          <p>{t("competitorGapCount", { count: comparison.gaps.length })}</p>
          <Link className="text-primary underline" href={comparison.shareUrl}>
            {t("openComparison")}
          </Link>
        </div>
      )}
      {error && (
        <div className="text-sm text-destructive">
          <p>{error}</p>
          {needsAccess && (
            <p className="mt-2">
              <Link className="underline" href="/sign-in">
                {t("signInCta")}
              </Link>{" "}
              ·{" "}
              <Link className="underline" href="/pricing">
                {t("upgradeCta")}
              </Link>{" "}
              ·{" "}
              <Link className="underline" href="/settings/billing">
                {t("buyCreditsCta")}
              </Link>
            </p>
          )}
        </div>
      )}
    </section>
  );
}

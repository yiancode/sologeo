"use client";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import ProFeatures from "@/components/geo-audit/pro-features";
import ReportActions from "@/components/geo-audit/report-actions";
import Share from "@/components/geo-audit/share";
import { Diagnostics, Findings, Summary } from "@/components/geo-audit/summary";
import { Button } from "@/components/ui/button";
import type { GeoAuditResult } from "@/lib/geo-audit";
import { normalizeDomain } from "@/lib/geo-audit/scoring";

function AuditContent() {
  const t = useTranslations("audit");
  const [url, setUrl] = useState("");
  const [data, setData] = useState<GeoAuditResult & { domain: string; persisted: boolean }>();
  const [loading, setLoading] = useState("");
  const [error, setError] = useState("");
  const started = useRef(false);
  const query = useSearchParams().get("url");
  const run = useCallback(
    async (input: string) => {
      const raw = input.trim();
      const target = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
      const domain = normalizeDomain(target);
      setData(undefined);
      if (!domain) {
        setError(t("invalid"));
        return;
      }
      setError("");
      setLoading(domain);
      try {
        const response = await fetch("/api/geo-audit", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ url: target }),
        });
        if (!response.ok) {
          setError(
            t(response.status === 429 ? "limited" : response.status === 400 ? "invalid" : "failed")
          );
          return;
        }
        const result = await response.json();
        if (result.error || !Number.isFinite(result.score) || !Array.isArray(result.issues)) {
          setError(t("failed"));
          return;
        }
        setData({ ...result, domain: result.domain || domain });
      } catch {
        setError(t("failed"));
      } finally {
        setLoading("");
      }
    },
    [t]
  );
  useEffect(() => {
    if (started.current || !query) return;
    started.current = true;
    setUrl(query);
    void run(query);
  }, [query, run]);
  return (
    <div className="site-width py-16">
      <h1 className="text-4xl font-bold">{t("title")}</h1>
      <p className="mt-3 text-muted-foreground">{t("subtitle")}</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!loading) void run(url);
        }}
        className="mt-8 flex flex-wrap gap-2 rounded-xl border border-primary bg-card p-2 ring-4 ring-muted"
      >
        <input
          aria-label={t("placeholder")}
          className="min-w-0 flex-1 rounded-md bg-card focus-visible:outline-2 px-3 py-2"
          placeholder={t("placeholder")}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <Button type="submit" disabled={!!loading}>
          {loading ? "…" : t("run")}
        </Button>
      </form>
      {loading && (
        <output className="block mt-6 text-primary animate-pulse">
          {t("running", { domain: loading })}
        </output>
      )}
      {error && (
        <p role="alert" className="mt-6 text-destructive">
          {error}
        </p>
      )}
      {data && (
        <div className="mt-10 space-y-6">
          <h2 className="break-all text-3xl font-bold">{data.domain}</h2>
          <Summary score={data.score} breakdown={data.breakdown} />
          <Diagnostics crawler={data.crawler} jsonLd={data.jsonLd} visibility={data.visibility} />
          {data.persisted ? (
            <Share domain={data.domain} score={data.score} />
          ) : (
            <p>{t("unsaved")}</p>
          )}
          <Findings issues={data.issues} />
          <ReportActions patches={data.patches} url={data.url} />
          <ProFeatures url={data.url} />
        </div>
      )}
    </div>
  );
}

export default function AuditPage() {
  return (
    <Suspense>
      <AuditContent />
    </Suspense>
  );
}

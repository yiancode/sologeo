"use client";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Suspense, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { GeoAuditResult } from "@/lib/geo-audit";

function AuditContent() {
  const t = useTranslations("audit");
  const [url, setUrl] = useState("");
  const [data, setData] = useState<GeoAuditResult & { reportUrl?: string }>();
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const searchParams = useSearchParams();
  useEffect(() => {
    const q = searchParams.get("url");
    if (q) setUrl(q);
  }, [searchParams]);
  const run = async () => {
    setLoading(true);
    try {
      const r = await fetch("/api/geo-audit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url }),
      });
      setData(await r.json());
    } finally {
      setLoading(false);
    }
  };
  return (
    <div className="site-width py-16">
      <h1 className="text-4xl font-bold">{t("title")}</h1>
      <p className="mt-3 text-muted-foreground">{t("subtitle")}</p>
      <div className="mt-8 flex flex-wrap gap-2 rounded-xl border border-primary bg-card p-2 ring-4 ring-muted">
        <input
          className="min-w-0 flex-1 rounded-md bg-card focus-visible:outline-2 px-3 py-2"
          placeholder={t("placeholder")}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <Button onClick={run} disabled={loading}>
          {loading ? "…" : t("run")}
        </Button>
      </div>
      {data && (
        <div className="geo-report mt-10 space-y-6">
          <div className="geo-ring w-40">
            <b>{data.score ?? 0}</b>
            <span className="text-lg">/100</span>
          </div>
          {data.reportUrl && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-muted p-4">
              <Link className="font-semibold text-primary underline" href={data.reportUrl}>
                {t("viewReport")}
              </Link>
              <Button
                className="text-primary"
                size="sm"
                variant="outline"
                onClick={() =>
                  navigator.clipboard
                    .writeText(`${window.location.origin}${data.reportUrl}`)
                    .then(() => {
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    })
                }
              >
                {copied ? t("copied") : t("copyReport")}
              </Button>
            </div>
          )}
          <h2 className="text-xl font-semibold">{t("issues")}</h2>
          <ul className="list-disc pl-6">
            {(data.issues || []).map((x, i: number) => (
              <li key={`${x.category}-${x.message}-${i}`}>{x.message}</li>
            ))}
          </ul>
          <h2 className="text-xl font-semibold">{t("patches")}</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {Object.entries(data.patches || {}).map(([k, v]) => (
              <div key={k} className="min-w-0 rounded-xl border bg-muted p-4">
                <div className="mb-2 font-mono text-primary">{k}</div>
                <pre className="max-h-64 overflow-auto mb-3 rounded-md bg-[#071b19] text-[#cbeede] p-4 text-xs">
                  {String(v)}
                </pre>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => navigator.clipboard.writeText(String(v))}
                >
                  {t("copy")}
                </Button>
              </div>
            ))}
          </div>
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

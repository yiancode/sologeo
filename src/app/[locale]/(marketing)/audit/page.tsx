"use client";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { GeoAuditResult } from "@/lib/geo-audit";
export default function AuditPage() {
  const t = useTranslations("audit");
  const [url, setUrl] = useState("");
  const [data, setData] = useState<GeoAuditResult>();
  const [loading, setLoading] = useState(false);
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
      <div className="mt-8 flex gap-2">
        <input
          className="flex-1 rounded-md border bg-background px-3 py-2"
          placeholder={t("placeholder")}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <Button onClick={run} disabled={loading}>
          {loading ? "…" : t("run")}
        </Button>
      </div>
      {data && (
        <div className="mt-10 space-y-6">
          <div className="text-6xl font-bold">
            {data.score ?? 0}
            <span className="text-lg">/100</span>
          </div>
          <h2 className="text-xl font-semibold">{t("issues")}</h2>
          <ul className="list-disc pl-6">
            {(data.issues || []).map((x, i: number) => (
              <li key={`${x.category}-${x.message}-${i}`}>{x.message}</li>
            ))}
          </ul>
          <h2 className="text-xl font-semibold">{t("patches")}</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {Object.entries(data.patches || {}).map(([k, v]) => (
              <div key={k}>
                <div className="mb-1 font-medium">{k}</div>
                <pre className="max-h-64 overflow-auto rounded-md border bg-muted p-4 text-xs">
                  {String(v)}
                </pre>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => navigator.clipboard.writeText(String(v))}
                >
                  Copy
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

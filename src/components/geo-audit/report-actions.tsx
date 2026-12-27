"use client";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

type Kit = Record<string, string> & { prompt: string };
export default function ReportActions({
  patches,
  url,
}: {
  patches: Record<string, unknown>;
  url: string;
}) {
  const t = useTranslations("audit");
  const [copied, setCopied] = useState("");
  const [kit, setKit] = useState<Kit | null>(null);
  const [error, setError] = useState("");
  const entries = useMemo(() => Object.entries(kit ?? patches), [kit, patches]);
  async function loadFullKit() {
    setError("");
    try {
      const response = await fetch("/api/geo-audit/fix-kit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || t("featureFailed"));
      if (data.kit) setKit(data.kit as Kit);
      else if (data.preview) setError(t("signInForFullKit"));
    } catch (e) {
      setError(e instanceof Error ? e.message : t("featureFailed"));
    }
  }
  function download() {
    if (!kit) return;
    const text = Object.entries(kit)
      .map(([name, value]) => `===== ${name} =====\n${value}`)
      .join("\n\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    link.download = "sologeo-fix-kit.txt";
    link.click();
    URL.revokeObjectURL(link.href);
  }
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">{t("fixPatches")}</h2>
        <div className="flex gap-2">
          <button
            type="button"
            className="rounded-md border px-3 py-2 text-sm"
            onClick={() => void loadFullKit()}
          >
            {kit ? t("refreshKit") : t("getFullKit")}
          </button>
          {kit && (
            <button
              type="button"
              className="rounded-md border px-3 py-2 text-sm"
              onClick={download}
            >
              {t("downloadKit")}
            </button>
          )}
        </div>
      </div>
      <div className="space-y-3">
        {entries.map(([name, value]) => (
          <div key={name} className="rounded-xl border bg-muted p-4">
            <b className="font-mono text-primary">{name}</b>
            <pre className="my-3 max-h-72 overflow-auto rounded-md bg-[#071b19] p-4 text-xs text-[#cbeede]">
              {String(value)}
            </pre>
            <button
              type="button"
              className="rounded-md border bg-card px-3 py-2 text-sm font-medium text-primary hover:border-primary"
              onClick={() =>
                navigator.clipboard.writeText(String(value)).then(() => {
                  setCopied(name);
                  setTimeout(() => setCopied(""), 1200);
                })
              }
            >
              {copied === name ? t("copied") : t("copy")}
            </button>
          </div>
        ))}
      </div>
      {!kit && <p className="text-sm text-muted-foreground">{t("fullKitGate")}</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </section>
  );
}

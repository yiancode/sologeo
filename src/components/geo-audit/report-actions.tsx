"use client";
import { useTranslations } from "next-intl";
import { useState } from "react";
export default function ReportActions({ patches }: { patches: Record<string, unknown> }) {
  const t = useTranslations("audit");
  const [copied, setCopied] = useState("");
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">{t("fixPatches")}</h2>
      {Object.entries(patches || {}).map(([k, v]) => (
        <div key={k} className="rounded-xl border bg-muted p-4">
          <b className="font-mono text-primary">{k}</b>
          <pre className="my-3 max-h-72 overflow-auto rounded-md bg-[#071b19] p-4 text-xs text-[#cbeede]">
            {String(v)}
          </pre>
          <button
            type="button"
            className="rounded-md border bg-card px-3 py-2 text-sm font-medium text-primary hover:border-primary"
            onClick={() =>
              navigator.clipboard.writeText(String(v)).then(() => {
                setCopied(k);
                setTimeout(() => setCopied(""), 1200);
              })
            }
          >
            {copied === k ? t("copied") : t("copy")}
          </button>
        </div>
      ))}
    </section>
  );
}

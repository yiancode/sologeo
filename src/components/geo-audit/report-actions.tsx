"use client";
import { useState } from "react";
export default function ReportActions({ patches }: { patches: Record<string, unknown> }) {
  const [copied, setCopied] = useState("");
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">Fix patches</h2>
      {Object.entries(patches || {}).map(([k, v]) => (
        <div key={k} className="rounded border p-3">
          <b>{k}</b>
          <pre className="overflow-auto text-xs">{String(v)}</pre>
          <button
            type="button"
            onClick={() =>
              navigator.clipboard.writeText(String(v)).then(() => {
                setCopied(k);
                setTimeout(() => setCopied(""), 1200);
              })
            }
          >
            {copied === k ? "Copied!" : "Copy"}
          </button>
        </div>
      ))}
    </section>
  );
}

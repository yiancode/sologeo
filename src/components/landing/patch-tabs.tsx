"use client";
import { Copy } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
export function PatchTabs({ samples }: { samples: string[] }) {
  const t = useTranslations("landing");
  const tabs = ["robots.txt", "llms.txt", "JSON-LD", "Next.js Metadata"];
  const [active, select] = useState(0);
  const [status, setStatus] = useState("copy");
  function activate(i: number) {
    select(i);
    setStatus("copy");
    document.getElementById(`patch-${i}`)?.focus();
  }
  return (
    <div className="geo-terminal">
      <div role="tablist" aria-label={t("fix")}>
        {tabs.map((name, i) => (
          <button
            type="button"
            role="tab"
            id={`patch-${i}`}
            aria-controls={`panel-${i}`}
            aria-selected={i === active}
            tabIndex={i === active ? 0 : -1}
            key={name}
            onClick={() => activate(i)}
            onKeyDown={(e) => {
              const next = new Map([
                ["Home", 0],
                ["End", tabs.length - 1],
                ["ArrowLeft", (i + tabs.length - 1) % tabs.length],
                ["ArrowRight", (i + 1) % tabs.length],
              ]).get(e.key);
              if (next !== undefined) {
                e.preventDefault();
                activate(next);
              }
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <button
        type="button"
        aria-live="polite"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(samples[active]);
            setStatus("copied");
          } catch {
            setStatus("failed");
          }
        }}
      >
        <Copy size={14} />
        {t(status)}
      </button>
      {tabs.map((name, i) => (
        <div
          key={name}
          hidden={active !== i}
          role="tabpanel"
          id={`panel-${i}`}
          aria-labelledby={`patch-${i}`}
          tabIndex={active === i ? 0 : -1}
        >
          <code>{samples[i]}</code>
        </div>
      ))}
    </div>
  );
}

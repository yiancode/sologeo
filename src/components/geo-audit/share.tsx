"use client";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { getReportPath, scoreToGrade } from "@/lib/geo-audit/scoring";
export default function Share({
  domain,
  score,
  publicPage = false,
}: {
  domain: string;
  score: number;
  publicPage?: boolean;
}) {
  const t = useTranslations("audit");
  const locale = useLocale();
  const [origin, setOrigin] = useState("");
  const [feedback, setFeedback] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const url = origin + getReportPath(domain, locale);
  const text = t("tweet", { domain, score, grade: scoreToGrade(score) });
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setFeedback(t("copied"));
    } catch {
      setFeedback(t("copyFailed"));
    }
    setTimeout(() => setFeedback(""), 2000);
  }
  return (
    <div className="flex flex-wrap gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
      <Button asChild>
        {publicPage ? (
          <Link href={`/audit?url=https://${domain}`}>{t("reaudit")}</Link>
        ) : (
          <Link href={getReportPath(domain)}>{t("viewReport")}</Link>
        )}
      </Button>
      <Button disabled={!origin} variant="outline" onClick={copy}>
        {feedback || t(publicPage ? "copyUrl" : "copyReport")}
      </Button>
      {origin && (
        <Button asChild variant="outline">
          <a
            target="_blank"
            rel="noopener noreferrer"
            href={`https://x.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`}
          >
            {t("shareX")}
          </a>
        </Button>
      )}
    </div>
  );
}

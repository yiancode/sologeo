import { useTranslations } from "next-intl";
import type { AuditIssue } from "@/lib/geo-audit";
import { categories, scoreToGrade } from "@/lib/geo-audit/scoring";

export function Summary({
  score,
  breakdown,
  children,
}: {
  score: number;
  breakdown?: Record<string, number>;
  children?: React.ReactNode;
}) {
  const t = useTranslations("audit");
  const grade = scoreToGrade(score);
  return (
    <section className="geo-report flex flex-wrap items-center gap-6">
      <div className="geo-ring w-40">
        <b>{score}</b>
        <span>/100</span>
      </div>
      <div className="space-y-3">
        <span
          data-grade={grade}
          className="geo-grade inline-block rounded-lg border bg-muted px-3 py-2 font-mono font-semibold text-primary"
        >
          {t("grade", { grade })}
        </span>
        {children}
      </div>
      {breakdown && (
        <div className="flex-1 basis-72 space-y-3">
          {categories.map(([key, max]) => (
            <div key={key}>
              <div className="flex justify-between text-sm mb-1">
                <span>{t(key)}</span>
                <span className="font-mono">
                  {breakdown[key]}/{max}
                </span>
              </div>
              <div className="h-2 rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${(100 * breakdown[key]) / max}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
export function Findings({ issues }: { issues: AuditIssue[] }) {
  const t = useTranslations("audit");
  return (
    <section>
      <h2 className="mb-3 text-xl font-semibold">{t("checks")}</h2>
      {!issues.length && <p>{t("clear")}</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {issues.map((item) => {
          const category = categories.find(([key]) => key === item.category);
          return (
            <div key={item.category + item.message} className="rounded-xl border bg-card p-4">
              <div className="flex justify-between text-primary font-semibold">
                {category ? t(category[0]) : item.category}
                <span className="font-mono">−{item.deduction}</span>
              </div>
              <p className="mt-2 text-sm">{item.message}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}

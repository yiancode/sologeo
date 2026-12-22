import { getTranslations } from "next-intl/server";
export default async function ReportPage() {
  const t = await getTranslations("audit");
  return (
    <div className="site-width py-20">
      <h1 className="text-4xl font-bold">GEO Report</h1>
      <p className="mt-4 text-muted-foreground">{t("private")}</p>
      <a className="mt-8 inline-block underline" href="/audit">
        {t("back")}
      </a>
    </div>
  );
}

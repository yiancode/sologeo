import { ArrowRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
export async function CTA() {
  const t = await getTranslations("landing");
  return (
    <section className="geo-grid">
      <div className="geo-wrap geo-row">
        <h2>{t("ctaTitle")}</h2>
        <Link href="/audit">
          {t("heroCta")} <ArrowRight size={18} />
        </Link>
      </div>
    </section>
  );
}

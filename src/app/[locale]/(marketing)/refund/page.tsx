import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { siteConfig } from "@/config/site.config";
import { localizedAlternates } from "@/lib/seo";
export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const zh = locale === "zh";
  return {
    title: zh ? "退款政策" : "Refund Policy",
    alternates: localizedAlternates("/refund", locale),
    openGraph: { images: ["/og.png"] },
  };
}
export default async function Page() {
  const locale = await getLocale();
  const zh = locale === "zh";
  return (
    <main className="site-width py-16">
      <article className="prose dark:prose-invert mx-auto">
        <h1>{zh ? "退款政策" : "Refund Policy"}</h1>
        <p>
          {zh
            ? "数字订阅和一次性积分包可在购买后 14 天内申请审核，前提是积分未被大量使用。请通过页脚显示的支持邮箱申请退款。Creem 是我们的记录商户，可能负责账单、税费和退款处理。"
            : "Digital subscriptions and one-time credit packs are eligible for review within 14 days of purchase when credits have not been materially used. Request a refund through the support email shown in the footer. Creem is our Merchant of Record and may process billing, taxes, and refunds."}
        </p>
        <p className="mt-6">
          {siteConfig.social.email ? (
            <>
              {" "}
              如需退款，请联系{" "}
              <a href={`mailto:${siteConfig.social.email}`}>{siteConfig.social.email}</a>
            </>
          ) : locale === "zh" ? (
            "如需退款，请通过产品支持渠道联系我们。"
          ) : (
            "For refund support, please contact us through the product support channel."
          )}
        </p>
      </article>
    </main>
  );
}

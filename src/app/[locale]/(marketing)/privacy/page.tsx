import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { siteConfig } from "@/config/site.config";
import { localizedAlternates } from "@/lib/seo";
export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const zh = locale === "zh";
  return {
    title: zh ? "隐私政策" : "Privacy Policy",
    alternates: localizedAlternates("/privacy", locale),
    openGraph: { images: ["/og.png"] },
  };
}
export default async function Page() {
  const locale = await getLocale();
  const zh = locale === "zh";
  return (
    <main className="site-width py-16">
      <article className="prose dark:prose-invert mx-auto">
        <h1>{zh ? "隐私政策" : "Privacy Policy"}</h1>
        <p>
          {zh
            ? "我们收集提供 SoloGEO 所需的账户、账单和使用信息，并使用服务商处理支付和基础设施。有关隐私请求请联系我们。"
            : "We collect account, billing, and usage information needed to provide SoloGEO. We use service providers to process payments and operate infrastructure. Contact us for privacy requests."}
        </p>
        <p className="mt-6">
          {siteConfig.social.email ? (
            <>
              {" "}
              如需帮助，请联系{" "}
              <a href={`mailto:${siteConfig.social.email}`}>{siteConfig.social.email}</a>
            </>
          ) : locale === "zh" ? (
            "如需帮助，请通过产品支持渠道联系我们。"
          ) : (
            "For support, please contact us through the product support channel."
          )}
        </p>
      </article>
    </main>
  );
}

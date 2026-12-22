import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { siteConfig } from "@/config/site.config";
import { localizedAlternates } from "@/lib/seo";
export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const zh = locale === "zh";
  return {
    title: zh ? "服务条款" : "Terms of Service",
    alternates: localizedAlternates("/terms", locale),
    openGraph: { images: ["/og.png"] },
  };
}
export default async function Page() {
  const locale = await getLocale();
  const zh = locale === "zh";
  return (
    <main className="site-width py-16">
      <article className="prose dark:prose-invert mx-auto">
        <h1>{zh ? "服务条款" : "Terms of Service"}</h1>
        <p>
          {zh
            ? "使用 SoloGEO 即表示您同意合法使用本服务。订阅会持续续期，直至取消。服务功能和可用性可能随产品改进而调整。"
            : "By using SoloGEO, you agree to use the service lawfully. Subscriptions renew until cancelled. Features and availability may change as we improve the service."}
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

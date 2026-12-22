import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { siteConfig } from "@/config/site.config";
import { localizedAlternates, localizedUrl } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const zh = locale === "zh";
  const title = zh ? "GEO 体检" : "GEO Audit";
  const socialTitle = zh ? "GEO 体检 | SoloGEO" : "GEO Audit | SoloGEO";
  const description = zh
    ? "使用 SoloGEO 检查网站的 GEO 表现"
    : "Check your website's GEO performance with SoloGEO";
  return {
    title,
    description,
    alternates: localizedAlternates("/audit", locale),
    openGraph: {
      title: socialTitle,
      description,
      url: localizedUrl("/audit", locale),
      locale: zh ? "zh_CN" : "en_US",
      images: [{ url: siteConfig.ogImage, width: 1200, height: 630 }],
    },
    twitter: {
      card: "summary_large_image",
      title: socialTitle,
      description,
      images: [siteConfig.ogImage],
    },
  };
}
export default function AuditLayout({ children }: { children: React.ReactNode }) {
  return children;
}

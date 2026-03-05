import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site.config";
import { getPostsByLocale } from "@/lib/blog";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = siteConfig.url;
  const locales = ["en", "zh"];

  const staticPages = ["", "/pricing", "/blog", "/blog/tags"];
  const staticEntries: MetadataRoute.Sitemap = [];
  for (const locale of locales) {
    const prefix = locale === "en" ? "" : `/${locale}`;
    for (const page of staticPages) {
      staticEntries.push({
        url: `${baseUrl}${prefix}${page}`,
        lastModified: new Date(),
        changeFrequency: page === "/blog" ? "daily" : "weekly",
        priority: page === "" ? 1.0 : 0.8,
      });
    }
  }

  const blogEntries: MetadataRoute.Sitemap = [];
  for (const locale of locales) {
    const prefix = locale === "en" ? "" : `/${locale}`;
    const posts = getPostsByLocale(locale);
    for (const post of posts) {
      blogEntries.push({
        url: `${baseUrl}${prefix}/blog/${post.slugAsParams}`,
        lastModified: new Date(post.date),
        changeFrequency: "monthly",
        priority: 0.6,
      });
    }
  }

  return [...staticEntries, ...blogEntries];
}

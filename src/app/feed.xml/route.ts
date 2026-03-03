import { siteConfig } from "@/config/site.config";
import { getPostsByLocale } from "@/lib/blog";
import { Feed } from "feed";

export async function GET() {
  const feed = new Feed({
    title: `${siteConfig.name} Blog`,
    description: siteConfig.description,
    id: siteConfig.url,
    link: siteConfig.url,
    language: "en",
    copyright: `All rights reserved ${new Date().getFullYear()}, ${siteConfig.name}`,
    feedLinks: {
      rss: `${siteConfig.url}/feed.xml`,
    },
  });

  const locales = ["en", "zh"];
  for (const locale of locales) {
    const posts = getPostsByLocale(locale);
    for (const post of posts) {
      const prefix = locale === "en" ? "" : `/${locale}`;
      feed.addItem({
        title: post.title,
        id: `${siteConfig.url}${prefix}/blog/${post.slugAsParams}`,
        link: `${siteConfig.url}${prefix}/blog/${post.slugAsParams}`,
        description: post.description,
        date: new Date(post.date),
        author: [{ name: post.author }],
        category: [
          ...(post.category ? [{ name: post.category }] : []),
          ...post.tags.map((tag) => ({ name: tag })),
        ],
      });
    }
  }

  return new Response(feed.rss2(), {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
    },
  });
}

import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Pagination } from "@/components/blog/pagination";
import { PostCard } from "@/components/blog/post-card";
import { TagList } from "@/components/blog/tag-list";
import { siteConfig } from "@/config/site.config";
import { getAllTags, getPostsByTag, paginatePosts } from "@/lib/blog";

interface TagPageProps {
  params: Promise<{ locale: string; tag: string }>;
  searchParams: Promise<{ page?: string }>;
}

export async function generateMetadata({ params }: TagPageProps): Promise<Metadata> {
  const { locale, tag } = await params;
  const t = await getTranslations({ locale, namespace: "blog" });
  const decodedTag = decodeURIComponent(tag);

  return {
    title: t("postsTaggedWith", { tag: decodedTag }),
    alternates: {
      canonical: `${siteConfig.url}/${locale === "en" ? "" : `${locale}/`}blog/tags/${tag}`,
    },
  };
}

export default async function TagPage({ params, searchParams }: TagPageProps) {
  const { locale, tag } = await params;
  const { page } = await searchParams;
  const t = await getTranslations({ locale, namespace: "blog" });
  const decodedTag = decodeURIComponent(tag);

  const allPosts = getPostsByTag(decodedTag, locale);
  const allTags = getAllTags(locale);
  const { items: posts, currentPage, totalPages } = paginatePosts(allPosts, Number(page) || 1);
  const prefix = locale === "en" ? "" : `/${locale}`;

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <Link
        href={`${prefix}/blog`}
        className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="h-4 w-4" />
        {t("backToBlog")}
      </Link>

      <header className="mb-10">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          {t("postsTaggedWith", { tag: decodedTag })}
        </h1>
      </header>

      <div className="grid gap-10 lg:grid-cols-[1fr_280px]">
        <div>
          {posts.length === 0 ? (
            <p className="text-muted-foreground">{t("noPosts")}</p>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2">
              {posts.map((post) => (
                <PostCard
                  key={post.slug}
                  slug={post.slugAsParams}
                  title={post.title}
                  description={post.description}
                  date={post.date}
                  image={post.image}
                  category={post.category}
                  tags={post.tags}
                  readingTime={post.metadata.readingTime}
                  locale={locale}
                />
              ))}
            </div>
          )}
          <Pagination currentPage={currentPage} totalPages={totalPages} />
        </div>

        <aside className="hidden lg:block">
          <div className="sticky top-20">
            <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              {t("tags")}
            </h2>
            <TagList tags={allTags} locale={locale} activeTag={decodedTag} />
          </div>
        </aside>
      </div>
    </div>
  );
}

import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Pagination } from "@/components/blog/pagination";
import { PostCard } from "@/components/blog/post-card";
import { siteConfig } from "@/config/site.config";
import { getPostsByCategory, paginatePosts } from "@/lib/blog";

interface CategoryPageProps {
  params: Promise<{ locale: string; category: string }>;
  searchParams: Promise<{ page?: string }>;
}

export async function generateMetadata({ params }: CategoryPageProps): Promise<Metadata> {
  const { locale, category } = await params;
  const t = await getTranslations({ locale, namespace: "blog" });
  const decodedCategory = decodeURIComponent(category);

  return {
    title: t("postsInCategory", { category: decodedCategory }),
    alternates: {
      canonical: `${siteConfig.url}/${locale === "en" ? "" : `${locale}/`}blog/categories/${category}`,
    },
  };
}

export default async function CategoryPage({ params, searchParams }: CategoryPageProps) {
  const { locale, category } = await params;
  const { page } = await searchParams;
  const t = await getTranslations({ locale, namespace: "blog" });
  const decodedCategory = decodeURIComponent(category);

  const allPosts = getPostsByCategory(decodedCategory, locale);
  const { items: posts, currentPage, totalPages } = paginatePosts(allPosts, Number(page) || 1);
  const prefix = locale === "en" ? "" : `/${locale}`;

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <Link
        href={`${prefix}/blog`}
        className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="h-4 w-4" />
        {t("backToBlog")}
      </Link>

      <header className="mb-10">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          {t("postsInCategory", { category: decodedCategory })}
        </h1>
      </header>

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
  );
}

import { TagList } from "@/components/blog/tag-list";
import { siteConfig } from "@/config/site.config";
import { getAllTags } from "@/lib/blog";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

interface TagsPageProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: TagsPageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "blog" });

  return {
    title: t("allTags"),
    description: t("description"),
    alternates: {
      canonical: `${siteConfig.url}/${locale === "en" ? "" : `${locale}/`}blog/tags`,
    },
  };
}

export default async function TagsPage({ params }: TagsPageProps) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "blog" });
  const tags = getAllTags(locale);

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <header className="mb-10">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{t("allTags")}</h1>
      </header>
      {tags.length === 0 ? (
        <p className="text-muted-foreground">{t("noPosts")}</p>
      ) : (
        <TagList tags={tags} locale={locale} />
      )}
    </div>
  );
}

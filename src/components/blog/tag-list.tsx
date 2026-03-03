import Link from "next/link";

interface TagListProps {
  tags: { tag: string; count: number }[];
  locale: string;
  activeTag?: string;
}

export function TagList({ tags, locale, activeTag }: TagListProps) {
  const prefix = locale === "en" ? "" : `/${locale}`;

  return (
    <div className="flex flex-wrap gap-2">
      {tags.map(({ tag, count }) => (
        <Link
          key={tag}
          href={`${prefix}/blog/tags/${encodeURIComponent(tag)}`}
          className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-sm transition-colors hover:bg-primary hover:text-primary-foreground ${
            activeTag === tag
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border text-muted-foreground"
          }`}
        >
          {tag}
          <span className="text-xs opacity-70">({count})</span>
        </Link>
      ))}
    </div>
  );
}

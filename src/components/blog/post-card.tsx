import { formatReadingTime } from "@/lib/blog";
import { cn } from "@/lib/utils";
import { Calendar, Clock } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

interface PostCardProps {
  slug: string;
  title: string;
  description: string;
  date: string;
  image?: string;
  category?: string;
  tags: string[];
  readingTime: number;
  locale: string;
  compact?: boolean;
}

export function PostCard({
  slug,
  title,
  description,
  date,
  image,
  category,
  tags,
  readingTime,
  locale,
  compact = false,
}: PostCardProps) {
  const href = `/${locale === "en" ? "" : `${locale}/`}blog/${slug}`;
  const formattedDate = new Date(date).toLocaleDateString(locale === "zh" ? "zh-CN" : "en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  if (compact) {
    return (
      <Link href={href} className="group block">
        <article className="rounded-lg border border-border p-4 transition-colors hover:bg-muted/50">
          <h3 className="font-medium group-hover:text-primary line-clamp-2">{title}</h3>
          <div className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              {formattedDate}
            </span>
            <span className="flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {formatReadingTime(readingTime, locale)}
            </span>
          </div>
        </article>
      </Link>
    );
  }

  return (
    <Link href={href} className="group block">
      <article className="overflow-hidden rounded-lg border border-border transition-colors hover:bg-muted/50">
        {image && (
          <div className="relative aspect-[2/1] overflow-hidden">
            <Image
              src={image}
              alt={title}
              fill
              className="object-cover transition-transform group-hover:scale-105"
            />
          </div>
        )}
        <div className={cn("p-5", image && "pt-4")}>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            {category && (
              <span className="rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary">
                {category}
              </span>
            )}
            <span className="flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              {formattedDate}
            </span>
            <span className="flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {formatReadingTime(readingTime, locale)}
            </span>
          </div>
          <h2 className="mt-2 text-xl font-semibold group-hover:text-primary line-clamp-2">
            {title}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground line-clamp-2">{description}</p>
          {tags.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {tags.slice(0, 3).map((tag) => (
                <span
                  key={tag}
                  className="rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>
      </article>
    </Link>
  );
}

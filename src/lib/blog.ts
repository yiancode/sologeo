import { posts } from "#site/content";

type Post = (typeof posts)[number];

export function getPostsByLocale(locale: string): Post[] {
  return posts
    .filter((post) => post.locale === locale && post.published)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

export function getPostBySlug(slug: string, locale: string): Post | undefined {
  return posts.find(
    (post) => post.slugAsParams === slug && post.locale === locale && post.published
  );
}

export function getAllTags(locale: string): { tag: string; count: number }[] {
  const tagMap = new Map<string, number>();
  for (const post of getPostsByLocale(locale)) {
    for (const tag of post.tags) {
      tagMap.set(tag, (tagMap.get(tag) || 0) + 1);
    }
  }
  return Array.from(tagMap.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count);
}

export function getAllCategories(locale: string): { category: string; count: number }[] {
  const catMap = new Map<string, number>();
  for (const post of getPostsByLocale(locale)) {
    if (post.category) {
      catMap.set(post.category, (catMap.get(post.category) || 0) + 1);
    }
  }
  return Array.from(catMap.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);
}

export function getPostsByTag(tag: string, locale: string): Post[] {
  return getPostsByLocale(locale).filter((post) => post.tags.includes(tag));
}

export function getPostsByCategory(category: string, locale: string): Post[] {
  return getPostsByLocale(locale).filter((post) => post.category === category);
}

export function getRelatedPosts(post: Post, limit = 3): Post[] {
  const candidates = posts.filter(
    (p) => p.locale === post.locale && p.slugAsParams !== post.slugAsParams && p.published
  );
  const scored = candidates.map((p) => {
    const commonTags = p.tags.filter((t) => post.tags.includes(t)).length;
    const sameCategory = p.category === post.category ? 1 : 0;
    return { post: p, score: commonTags * 2 + sameCategory };
  });
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.post);
}

export function paginatePosts<T>(items: T[], page: number, perPage = 10) {
  const totalPages = Math.max(1, Math.ceil(items.length / perPage));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const start = (currentPage - 1) * perPage;
  return {
    items: items.slice(start, start + perPage),
    currentPage,
    totalPages,
    hasNext: currentPage < totalPages,
    hasPrev: currentPage > 1,
  };
}

export function formatReadingTime(minutes: number, locale: string): string {
  const rounded = Math.max(1, Math.ceil(minutes));
  if (locale === "zh") {
    return `${rounded} 分钟阅读`;
  }
  return `${rounded} min read`;
}

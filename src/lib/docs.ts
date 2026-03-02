import { docs } from "#site/content";

type Doc = (typeof docs)[number];

export function getDocsByLocale(locale: string): Doc[] {
  return docs
    .filter((doc) => doc.locale === locale && doc.published)
    .sort((a, b) => a.order - b.order);
}

export function getDocBySlug(slug: string, locale: string): Doc | undefined {
  return docs.find((doc) => doc.slugAsParams === slug && doc.locale === locale && doc.published);
}

export interface DocSection {
  title: string;
  docs: Doc[];
}

export function getDocSections(locale: string): DocSection[] {
  const allDocs = getDocsByLocale(locale);
  const sectionMap = new Map<string, Doc[]>();

  for (const doc of allDocs) {
    const section = doc.section;
    if (!sectionMap.has(section)) {
      sectionMap.set(section, []);
    }
    sectionMap.get(section)!.push(doc);
  }

  return Array.from(sectionMap.entries()).map(([title, docs]) => ({
    title,
    docs,
  }));
}

export function getAdjacentDocs(
  slug: string,
  locale: string
): { prev: Doc | null; next: Doc | null } {
  const allDocs = getDocsByLocale(locale);
  const index = allDocs.findIndex((doc) => doc.slugAsParams === slug);

  return {
    prev: index > 0 ? allDocs[index - 1] : null,
    next: index < allDocs.length - 1 ? allDocs[index + 1] : null,
  };
}

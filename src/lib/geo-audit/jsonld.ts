export const PRIMARY_ENTITY_TYPES = [
  "SoftwareApplication",
  "WebApplication",
  "Product",
  "Service",
  "LocalBusiness",
  "Article",
  "BlogPosting",
] as const;

const PRIMARY_ENTITY_RECOMMENDATION = PRIMARY_ENTITY_TYPES.join("/");

export type JsonLdAnalysis = {
  totalBlocks: number;
  validBlocks: number;
  invalidBlocks: number;
  types: string[];
  missingTypes: string[];
};

export function formatJsonLdTypes(
  t: (key: "jsonLdTypes" | "none", values?: { types: string }) => string,
  types?: readonly string[]
) {
  return t("jsonLdTypes", { types: types?.join(", ") || t("none") });
}

export function getJsonLdCoverage(types: readonly string[]) {
  const typeSet = new Set(types);
  const organization = typeSet.has("Organization");
  const webSite = typeSet.has("WebSite");
  const primaryEntity = PRIMARY_ENTITY_TYPES.some((type) => typeSet.has(type));
  const faqPage = typeSet.has("FAQPage");

  return {
    organization,
    webSite,
    primaryEntity,
    faqPage,
    points: [organization, webSite, primaryEntity, faqPage].filter(Boolean).length * 2,
  };
}

function collectTypes(value: unknown, result: Set<string>) {
  if (Array.isArray(value)) {
    value.forEach((item) => {
      collectTypes(item, result);
    });
    return;
  }
  if (!value || typeof value !== "object") return;
  const record = value as Record<string, unknown>;
  const type = record["@type"];
  if (typeof type === "string") result.add(type);
  if (Array.isArray(type)) {
    type.forEach((item) => {
      if (typeof item === "string") result.add(item);
    });
  }
  if (record["@graph"]) collectTypes(record["@graph"], result);
}

export function analyzeJsonLd(html: string): JsonLdAnalysis {
  const blocks = [
    ...html.matchAll(
      /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
    ),
  ];
  const types = new Set<string>();
  let validBlocks = 0;
  let invalidBlocks = 0;
  for (const match of blocks) {
    try {
      collectTypes(JSON.parse(match[1].trim()), types);
      validBlocks++;
    } catch {
      invalidBlocks++;
    }
  }
  const normalized = [...types].sort((a, b) => a.localeCompare(b));
  const coverage = getJsonLdCoverage(normalized);
  return {
    totalBlocks: blocks.length,
    validBlocks,
    invalidBlocks,
    types: normalized,
    missingTypes: [
      !coverage.organization && "Organization",
      !coverage.webSite && "WebSite",
      !coverage.primaryEntity && PRIMARY_ENTITY_RECOMMENDATION,
      !coverage.faqPage && "FAQPage",
    ].filter((type): type is string => Boolean(type)),
  };
}

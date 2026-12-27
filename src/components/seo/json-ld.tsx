import { siteConfig } from "@/config/site.config";
import { serializeJsonLd } from "@/lib/seo";

/** Schema.org structured data, read by search engines and AI answer engines. */
function JsonLd({ data }: { data: { "@type": string; [key: string]: unknown } }) {
  return (
    <script
      type="application/ld+json"
      // biome-ignore lint/security/noDangerouslySetInnerHtml: React would HTML-escape the quotes in a text child, which breaks the JSON; serializeJsonLd escapes `<`
      dangerouslySetInnerHTML={{
        __html: serializeJsonLd({ "@context": "https://schema.org", ...data }),
      }}
    />
  );
}

const absoluteUrl = (path: string) => new URL(path, siteConfig.url).toString();

const publisher = {
  "@type": "Organization",
  name: siteConfig.name,
  url: siteConfig.url,
  logo: absoluteUrl("/logo.png"),
};

export function OrganizationJsonLd({ locale = "en" }: { locale?: string }) {
  const { github, twitter, discord } = siteConfig.social;
  return (
    <JsonLd
      data={{
        ...publisher,
        description:
          locale === "zh" ? "SoloGEO — GEO 体检、修复补丁与 MCP 工具" : siteConfig.description,
        inLanguage: locale,
        email: siteConfig.social.email,
        sameAs: [github, twitter, discord].filter(Boolean),
      }}
    />
  );
}

export function SoftwareApplicationJsonLd({ locale = "en" }: { locale?: string }) {
  return (
    <JsonLd
      data={{
        "@type": "SoftwareApplication",
        name: siteConfig.name,
        description:
          locale === "zh" ? "SoloGEO — GEO 体检、修复补丁与 MCP 工具" : siteConfig.description,
        inLanguage: locale,
        url: siteConfig.url,
        image: absoluteUrl(siteConfig.ogImage),
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        offers: siteConfig.plans.map((plan) => ({
          "@type": "Offer",
          name: plan.name,
          price: plan.monthlyPrice,
          priceCurrency: "USD",
          ...(plan.monthlyPrice > 0 && {
            priceSpecification: {
              "@type": "UnitPriceSpecification",
              price: plan.monthlyPrice,
              priceCurrency: "USD",
              unitCode: "MON",
            },
          }),
        })),
      }}
    />
  );
}

export function WebSiteJsonLd({ locale = "en" }: { locale?: string }) {
  return (
    <JsonLd
      data={{
        "@type": "WebSite",
        name: siteConfig.name,
        url: siteConfig.url,
        inLanguage: locale,
      }}
    />
  );
}

/** Only use this for questions that are visible on the same page. */
export function FaqJsonLd({
  items,
}: {
  items: ReadonlyArray<{ question: string; answer: string }>;
}) {
  if (items.length === 0) return null;
  return (
    <JsonLd
      data={{
        "@type": "FAQPage",
        mainEntity: items.map((item) => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: { "@type": "Answer", text: item.answer },
        })),
      }}
    />
  );
}

export function ArticleJsonLd(props: {
  type?: "BlogPosting" | "TechArticle";
  url: string;
  title: string;
  description: string;
  locale: string;
  datePublished?: string;
  author?: string;
  image?: string;
}) {
  return (
    <JsonLd
      data={{
        "@type": props.type ?? "BlogPosting",
        headline: props.title,
        description: props.description,
        inLanguage: props.locale,
        mainEntityOfPage: props.url,
        image: absoluteUrl(props.image ?? siteConfig.ogImage),
        publisher,
        author: props.author ? { "@type": "Person", name: props.author } : publisher,
        ...(props.datePublished && { datePublished: props.datePublished }),
      }}
    />
  );
}

export function BreadcrumbJsonLd({ items }: { items: { name: string; url: string }[] }) {
  return (
    <JsonLd
      data={{
        "@type": "BreadcrumbList",
        itemListElement: items.map((item, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: item.name,
          item: item.url,
        })),
      }}
    />
  );
}

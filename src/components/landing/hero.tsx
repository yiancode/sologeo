import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site.config";
import Link from "next/link";

export function Hero() {
  const { hero } = siteConfig.landing;

  return (
    <section className="relative overflow-hidden py-24 md:py-32">
      {/* Background decoration */}
      <div className="absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute left-[50%] top-0 h-[600px] w-[600px] -translate-x-1/2 rounded-full bg-gradient-to-br from-primary/10 to-transparent blur-3xl" />
      </div>

      <div className="container mx-auto max-w-4xl px-4 text-center">
        <Badge variant="secondary" className="mb-6">
          {hero.badge}
        </Badge>

        <h1 className="text-4xl font-bold tracking-tight md:text-6xl lg:text-7xl">
          {hero.headline.split("\n").map((line, i) => (
            <span key={i}>
              {line}
              {i < hero.headline.split("\n").length - 1 && <br />}
            </span>
          ))}
        </h1>

        <p className="mt-6 max-w-2xl mx-auto text-lg text-muted-foreground md:text-xl">
          {hero.subheadline}
        </p>

        <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
          <Button size="lg" asChild>
            <Link href={hero.ctaPrimary.href}>{hero.ctaPrimary.text}</Link>
          </Button>
          <Button size="lg" variant="outline" asChild>
            <Link href={hero.ctaSecondary.href} target="_blank" rel="noopener noreferrer">
              {hero.ctaSecondary.text}
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site.config";

export function CTA() {
  return (
    <section className="py-20 bg-primary text-primary-foreground">
      <div className="container mx-auto max-w-4xl px-4 text-center">
        <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
          Ready to build your AI SaaS?
        </h2>
        <p className="mt-4 text-lg opacity-90 max-w-xl mx-auto">
          Join hundreds of indie developers shipping AI products with {siteConfig.name}.
        </p>
        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
          <Button size="lg" variant="secondary" asChild>
            <Link href="/sign-up">Get Started Free</Link>
          </Button>
          <Button
            size="lg"
            variant="outline"
            className="border-primary-foreground/20 hover:bg-primary-foreground/10"
            asChild
          >
            <Link href={siteConfig.social.github} target="_blank" rel="noopener noreferrer">
              Star on GitHub
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

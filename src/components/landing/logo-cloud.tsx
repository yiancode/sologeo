import { siteConfig } from "@/config/site.config";

export function LogoCloud() {
  const { logoCloud } = siteConfig.landing;

  return (
    <section className="py-12 border-y bg-muted/20">
      <div className="container mx-auto max-w-5xl px-4">
        <p className="text-center text-sm text-muted-foreground mb-8">
          Built with industry-standard tools
        </p>
        <div className="flex flex-wrap items-center justify-center gap-8">
          {logoCloud.map((item) => (
            <div
              key={item.name}
              className="flex items-center gap-2 text-sm font-medium text-muted-foreground"
            >
              {/* Logo images would go here if available */}
              <span>{item.name}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

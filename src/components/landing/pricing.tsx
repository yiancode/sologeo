"use client";

import { ArrowRight, Check } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site.config";
import { useRouter } from "@/i18n/navigation";
import { useSession } from "@/lib/auth/client";
import { cn } from "@/lib/utils";

const maxSavings = Math.max(
  0,
  ...siteConfig.plans.map(({ monthlyPrice, yearlyPrice }) => {
    if (!monthlyPrice || !yearlyPrice) return 0;
    return Math.round((1 - yearlyPrice / (monthlyPrice * 12)) * 100);
  })
);

export function Pricing() {
  const t = useTranslations("pricing");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const format = useFormatter();
  const router = useRouter();
  const { data: session, isPending } = useSession();
  const [interval, setInterval] = useState<"monthly" | "yearly">("monthly");
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);

  const price = (amount: number) =>
    format.number(amount, {
      style: "currency",
      currency: "USD",
      currencyDisplay: "narrowSymbol",
      minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
      maximumFractionDigits: 2,
    });

  const handleCheckout = async (
    planKey: string,
    isFree: boolean,
    type: "subscription" | "pro_pass" = "subscription"
  ) => {
    if (!session || isFree) {
      router.push(session ? "/dashboard" : "/sign-up");
      return;
    }
    setLoadingPlan(`${planKey}:${type}`);
    try {
      const res = await fetch("/api/payment/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, planKey, interval, locale }),
      });
      if (!res.ok) throw new Error("Checkout failed");
      const { url } = await res.json();
      if (!url || typeof url !== "string") throw new Error("Missing checkout URL");
      window.location.href = url;
    } catch {
      toast.error(tCommon("error"));
    } finally {
      setLoadingPlan(null);
    }
  };

  return (
    <section
      id="pricing"
      aria-labelledby="pricing-title"
      className="scroll-mt-20 border-y bg-background py-16 text-foreground sm:py-24"
    >
      <div className="mx-auto max-w-4xl px-5 sm:px-8">
        <div className="mb-10 text-center">
          <h2 id="pricing-title" className="text-3xl font-semibold tracking-tight md:text-4xl">
            {t("title")}
          </h2>
          <p className="mx-auto mt-4 max-w-lg text-pretty leading-relaxed text-muted-foreground">
            {t("subtitle")}
          </p>
          <fieldset className="mt-7 inline-flex rounded-full bg-muted p-1 text-sm font-medium">
            <legend className="sr-only">{t("billingCycle")}</legend>
            {(["monthly", "yearly"] as const).map((cycle) => (
              <button
                key={cycle}
                type="button"
                aria-pressed={interval === cycle}
                disabled={!!loadingPlan}
                onClick={() => setInterval(cycle)}
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-full px-4 py-2 transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                  interval === cycle
                    ? "bg-card text-primary shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {t(cycle)}
                {cycle === "yearly" && maxSavings > 0 && (
                  <span className="text-xs font-semibold text-primary">
                    {t("savePercent", { percent: maxSavings })}
                  </span>
                )}
              </button>
            ))}
          </fieldset>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          {siteConfig.plans.map((plan) => {
            const isFree = plan.monthlyPrice === 0;
            const yearly = interval === "yearly" && !isFree;
            const monthlyPrice = yearly ? plan.yearlyPrice / 12 : plan.monthlyPrice;
            const credits = isFree
              ? t("signupCredits", { count: siteConfig.auth.newUserCredits })
              : t("creditsPerMonth", { count: plan.credits });
            const action = isFree
              ? t(session ? "dashboard" : "getStarted")
              : t("choosePlan", { name: plan.name });

            return (
              <article
                key={plan.key}
                className={cn(
                  "flex flex-col rounded-2xl border p-6 sm:p-8",
                  plan.popular
                    ? "border-primary bg-accent shadow-lg shadow-primary/5"
                    : "border-border bg-card"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xl font-semibold">{t("planName", { name: plan.name })}</h3>
                  {plan.popular && (
                    <span className="rounded-full bg-card font-mono px-3 py-1 text-xs font-semibold text-primary">
                      {t("mostPopular")}
                    </span>
                  )}
                </div>
                <div className="mt-6 text-sm text-muted-foreground" aria-live="polite">
                  <span className="me-1 text-5xl font-semibold tracking-tight text-foreground tabular-nums">
                    {price(monthlyPrice)}
                  </span>
                  {t("perMonth")}
                  <p className="mt-2">
                    {isFree
                      ? t("noSubscription")
                      : yearly
                        ? t("billedYearly", { amount: price(plan.yearlyPrice) })
                        : t("billedMonthly")}
                  </p>
                </div>
                <ul className="my-6 flex-1 space-y-3 border-t pt-6 text-sm text-card-foreground">
                  {[credits, ...plan.features.map((key) => t(`features.${key}`))].map((feature) => (
                    <li key={feature} className="flex items-start gap-3">
                      <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
                      {feature}
                    </li>
                  ))}
                </ul>
                <Button
                  className="h-11 w-full rounded-lg font-semibold"
                  variant={plan.popular ? "default" : "outline"}
                  disabled={isPending || !!loadingPlan}
                  onClick={() => handleCheckout(plan.key, isFree)}
                >
                  {loadingPlan === `${plan.key}:subscription` ? tCommon("loading") : action}
                  <ArrowRight aria-hidden="true" />
                </Button>
                {!isFree && (
                  <>
                    <Button
                      className="mt-3 h-11 w-full rounded-lg border-primary/40 bg-card font-semibold text-primary hover:bg-accent"
                      variant="outline"
                      disabled={isPending || !!loadingPlan}
                      onClick={() => handleCheckout(plan.key, false, "pro_pass")}
                    >
                      {loadingPlan === `${plan.key}:pro_pass`
                        ? tCommon("loading")
                        : t("oneTimePass")}
                    </Button>
                    <p className="mt-2 text-center text-xs text-muted-foreground">
                      {t(
                        interval === "yearly" ? "oneTimePassYearlyNote" : "oneTimePassMonthlyNote"
                      )}
                    </p>
                  </>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

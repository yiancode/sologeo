import { type NextRequest, NextResponse } from "next/server";
import { siteConfig } from "@/config/site.config";
import { auth } from "@/lib/auth";
import { getPaymentProvider } from "@/lib/payment";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL!;

export async function POST(request: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const {
      type,
      planKey,
      interval = "monthly",
      priceId,
      provider = "stripe",
      currency = "usd",
    } = await request.json();

    const paymentProvider = getPaymentProvider(provider);
    let url: string;

    if (type === "subscription") {
      const plan = siteConfig.plans.find((p) => p.key === planKey);
      if (!plan) {
        return NextResponse.json({ error: "Invalid plan" }, { status: 400 });
      }

      const resolvedPriceId =
        priceId ||
        (provider === "stripe"
          ? plan.stripePriceIds[interval as "monthly" | "yearly"]
          : plan.creemProductIds[interval as "monthly" | "yearly"]);

      if (!resolvedPriceId) {
        return NextResponse.json({ error: "Price ID not configured" }, { status: 400 });
      }

      const result = await paymentProvider.createSubscriptionCheckout({
        userId: session.user.id,
        email: session.user.email,
        priceId: resolvedPriceId,
        planKey,
        interval,
        successUrl: `${APP_URL}/settings/billing?success=true`,
        cancelUrl: `${APP_URL}/settings/billing?canceled=true`,
        currency,
      });

      url = result.url;
    } else if (type === "credits") {
      const pack = siteConfig.creditPacks.find((p) => p.key === planKey);
      if (!pack) {
        return NextResponse.json({ error: "Invalid credit pack" }, { status: 400 });
      }

      const resolvedPriceId = priceId || pack.stripePriceId;

      const result = await paymentProvider.createOneTimeCheckout({
        userId: session.user.id,
        email: session.user.email,
        priceId: resolvedPriceId,
        description: `${pack.credits} credits`,
        successUrl: `${APP_URL}/settings/billing?success=true`,
        cancelUrl: `${APP_URL}/settings/billing?canceled=true`,
        currency,
      });

      url = result.url;
    } else {
      return NextResponse.json({ error: "Invalid checkout type" }, { status: 400 });
    }

    return NextResponse.json({ url });
  } catch (error) {
    console.error("[Checkout] Error:", error);
    return NextResponse.json({ error: "Checkout failed" }, { status: 500 });
  }
}

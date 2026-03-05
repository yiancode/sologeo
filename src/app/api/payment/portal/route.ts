import { eq } from "drizzle-orm";
import { type NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { user } from "@/db/schema/auth";
import { auth } from "@/lib/auth";
import { CreemProvider } from "@/lib/payment/creem";
import { StripeProvider } from "@/lib/payment/stripe";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

export async function POST(request: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { provider } = await request.json().catch(() => ({ provider: "stripe" }));
    const [appUser] = await db.select().from(user).where(eq(user.id, session.user.id));

    const returnUrl = `${APP_URL}/settings/billing`;

    if (provider === "creem") {
      if (!appUser?.creemCustomerId) {
        return NextResponse.json({ error: "No Creem billing account found" }, { status: 404 });
      }
      const creem = new CreemProvider();
      const { url } = await creem.createPortalSession({
        customerId: appUser.creemCustomerId,
        returnUrl,
      });
      return NextResponse.json({ url });
    }

    // Default: Stripe
    if (!appUser?.stripeCustomerId) {
      return NextResponse.json({ error: "No billing account found" }, { status: 404 });
    }
    const stripe = new StripeProvider();
    const { url } = await stripe.createPortalSession({
      customerId: appUser.stripeCustomerId,
      returnUrl,
    });

    return NextResponse.json({ url });
  } catch (error) {
    console.error("[Portal] Error:", error);
    return NextResponse.json({ error: "Failed to open billing portal" }, { status: 500 });
  }
}

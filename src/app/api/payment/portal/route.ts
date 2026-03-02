import { auth } from "@/lib/auth";
import { db } from "@/db";
import { user } from "@/db/schema/auth";
import { eq } from "drizzle-orm";
import { StripeProvider } from "@/lib/payment/stripe";
import { type NextRequest, NextResponse } from "next/server";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL!;

export async function POST(request: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [appUser] = await db
      .select()
      .from(user)
      .where(eq(user.id, session.user.id));

    if (!appUser?.stripeCustomerId) {
      return NextResponse.json({ error: "No billing account found" }, { status: 404 });
    }

    const stripe = new StripeProvider();
    const { url } = await stripe.createPortalSession({
      customerId: appUser.stripeCustomerId,
      returnUrl: `${APP_URL}/settings/billing`,
    });

    return NextResponse.json({ url });
  } catch (error) {
    console.error("[Portal] Error:", error);
    return NextResponse.json({ error: "Failed to open billing portal" }, { status: 500 });
  }
}

import { z } from "zod";
import { db } from "@/db";
import { geoComparisons } from "@/db/schema";
import { type CreditHold, holdCredits, settleCredits } from "@/lib/ai/credits";
import { auth } from "@/lib/auth";
import { HomepageFetchError } from "@/lib/geo-audit";
import { GEO_COMPARE_COST, runComparison } from "@/lib/geo-audit/compare";
import { normalizeDomain } from "@/lib/geo-audit/reports";

const asUrl = (value: unknown) => {
  if (typeof value !== "string") return value;
  return /^[a-z][a-z\d+.-]*:\/\//i.test(value.trim()) ? value.trim() : `https://${value.trim()}`;
};
const input = z.object({
  target: z.preprocess(asUrl, z.string().url()),
  competitors: z.array(z.preprocess(asUrl, z.string().url())).min(1).max(3),
});
export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session)
    return Response.json({ error: "UNAUTHORIZED", code: "UNAUTHORIZED" }, { status: 401 });
  let parsed: z.infer<typeof input>;
  try {
    parsed = input.parse(await request.json());
  } catch {
    return Response.json({ error: "INVALID_INPUT", code: "INVALID_INPUT" }, { status: 400 });
  }
  let hold: CreditHold;
  try {
    hold = await holdCredits(session.user.id, GEO_COMPARE_COST, "GEO competitor comparison");
  } catch (error) {
    if (!(error instanceof Error) || !error.message.startsWith("Insufficient credits")) {
      return Response.json(
        { error: "CREDIT_SERVICE_UNAVAILABLE", code: "CREDIT_SERVICE_UNAVAILABLE" },
        { status: 503 }
      );
    }
    return Response.json(
      { error: "INSUFFICIENT_CREDITS", code: "INSUFFICIENT_CREDITS", required: GEO_COMPARE_COST },
      { status: 402 }
    );
  }
  try {
    const result = await runComparison(parsed.target, parsed.competitors);
    await settleCredits(hold, GEO_COMPARE_COST, "GEO comparison completed");
    const id = crypto.randomUUID();
    if (process.env.DATABASE_URL)
      await db.insert(geoComparisons).values({
        id,
        userId: session.user.id,
        targetDomain: normalizeDomain(parsed.target) ?? parsed.target,
        result: { ...result, id },
      });
    return Response.json({
      ...result,
      id,
      cost: GEO_COMPARE_COST,
      shareUrl: `/reports/compare/${id}`,
    });
  } catch (error) {
    await settleCredits(hold, 0, "Refund for failed GEO comparison");
    if (error instanceof HomepageFetchError) {
      return Response.json(
        { error: error.message, code: "HOMEPAGE_FETCH_FAILED", refunded: true },
        { status: 502 }
      );
    }
    return Response.json(
      { error: "COMPARISON_FAILED", code: "COMPARISON_FAILED", refunded: true },
      { status: 502 }
    );
  }
}

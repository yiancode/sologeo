import { z } from "zod";
import { db } from "@/db";
import { geoDeepScans } from "@/db/schema";
import { type CreditHold, holdCredits, settleCredits } from "@/lib/ai/credits";
import { auth } from "@/lib/auth";
import { GEO_DEEP_SCAN_COST, runDeepScan } from "@/lib/geo-audit/deep-scan";

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session)
    return Response.json({ error: "UNAUTHORIZED", code: "UNAUTHORIZED" }, { status: 401 });
  let url: string;
  try {
    const value = z
      .object({ url: z.string().min(1) })
      .parse(await request.json())
      .url.trim();
    url = /^[a-z][a-z\d+.-]*:\/\//i.test(value) ? value : `https://${value}`;
    // Validate the normalized URL before spending credits.
    new URL(url);
  } catch {
    return Response.json({ error: "INVALID_INPUT", code: "INVALID_INPUT" }, { status: 400 });
  }
  let hold: CreditHold;
  try {
    hold = await holdCredits(session.user.id, GEO_DEEP_SCAN_COST, "GEO deep scan");
  } catch (error) {
    if (!(error instanceof Error) || !error.message.startsWith("Insufficient credits")) {
      return Response.json(
        { error: "CREDIT_SERVICE_UNAVAILABLE", code: "CREDIT_SERVICE_UNAVAILABLE" },
        { status: 503 }
      );
    }
    return Response.json(
      { error: "INSUFFICIENT_CREDITS", code: "INSUFFICIENT_CREDITS", required: GEO_DEEP_SCAN_COST },
      { status: 402 }
    );
  }
  try {
    const result = await Promise.race([
      runDeepScan(url),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Deep scan timed out")), 60_000)
      ),
    ]);
    await settleCredits(hold, GEO_DEEP_SCAN_COST, "GEO deep scan completed");
    const id = crypto.randomUUID();
    if (process.env.DATABASE_URL)
      await db.insert(geoDeepScans).values({
        id,
        userId: session.user.id,
        url: result.url,
        averageScore: Math.round(result.averageScore),
        result,
      });
    return Response.json({ ...result, id, cost: GEO_DEEP_SCAN_COST });
  } catch (_error) {
    await settleCredits(hold, 0, "Refund for failed GEO deep scan");
    return Response.json(
      { error: "DEEP_SCAN_FAILED", code: "DEEP_SCAN_FAILED", refunded: true },
      { status: 502 }
    );
  }
}

import { eq } from "drizzle-orm";
import { db } from "@/db";
import { geoComparisons } from "@/db/schema";
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!process.env.DATABASE_URL) return Response.json({ error: "Not found" }, { status: 404 });
  const [row] = await db
    .select({ result: geoComparisons.result })
    .from(geoComparisons)
    .where(eq(geoComparisons.id, id))
    .limit(1);
  return row ? Response.json(row.result) : Response.json({ error: "Not found" }, { status: 404 });
}

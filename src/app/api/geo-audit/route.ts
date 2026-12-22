import { z } from "zod";
import { auditSite } from "@/lib/geo-audit";
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = z.object({ url: z.string().url() }).parse(body);
    return Response.json(await auditSite(parsed.url));
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : "Invalid request" },
      { status: 400 }
    );
  }
}

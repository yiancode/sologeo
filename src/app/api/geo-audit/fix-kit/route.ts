import { z } from "zod";
import { auth } from "@/lib/auth";
import { auditSite } from "@/lib/geo-audit";
import { generateFixKit, previewFixKit } from "@/lib/geo-audit/fix-kit";

const input = z.object({ url: z.string().url() });
export async function POST(request: Request) {
  let url: string;
  try {
    url = input.parse(await request.json()).url;
  } catch {
    return Response.json({ error: "Invalid URL" }, { status: 400 });
  }
  try {
    const result = await auditSite(url);
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) return Response.json({ gated: true, ...previewFixKit(result) });
    return Response.json({ gated: false, kit: generateFixKit(result) });
  } catch {
    return Response.json({ error: "Could not generate Fix Kit" }, { status: 502 });
  }
}

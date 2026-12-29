import { createHash, randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { analyticsEvents } from "@/db/schema";
import { auth } from "@/lib/auth";

const TYPES = new Set([
  "pageview",
  "audit_started",
  "audit_completed",
  "signup",
  "checkout_started",
  "purchase",
]);
function internal(email?: string | null) {
  const list = (process.env.ADMIN_INTERNAL_EMAILS || "yian20133213@gmail.com")
    .split(",")
    .map((x) => x.trim().toLowerCase());
  return !!email && list.includes(email.toLowerCase());
}
export async function POST(req: Request) {
  try {
    const h = await headers();
    const ua = h.get("user-agent") || "";
    const ip = h.get("x-forwarded-for")?.split(",")[0] || h.get("x-real-ip") || "unknown";
    const body = await req.json();
    const path = String(body.path || "");
    const type = String(body.event_type || "");
    if (!TYPES.has(type) || path.startsWith("/admin") || /bot|crawler|spider|headless/i.test(ua))
      return NextResponse.json({ ok: true, ignored: true });
    let referrer_host: string | undefined;
    try {
      const u = new URL(String(body.referrer || ""));
      if (u.hostname && u.hostname !== new URL(req.url).hostname) referrer_host = u.hostname;
    } catch {}
    const day = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    const visitor_hash = createHash("sha256")
      .update(
        `${process.env.ANALYTICS_SALT || process.env.BETTER_AUTH_SECRET || "salt"}:${day}:${ip}:${ua}`
      )
      .digest("hex");
    let userId: string | undefined, email: string | undefined;
    try {
      const s = await auth.api.getSession({ headers: h });
      userId = s?.user?.id;
      email = s?.user?.email;
    } catch {}
    await db.insert(analyticsEvents).values({
      id: randomUUID(),
      eventType: type,
      path,
      locale: body.locale || null,
      referrerHost: referrer_host || null,
      utmSource: body.utm_source || null,
      utmMedium: body.utm_medium || null,
      utmCampaign: body.utm_campaign || null,
      visitorHash: visitor_hash,
      userId: userId || null,
      isInternal: internal(email),
      metadata: body.metadata || null,
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: true });
  }
}

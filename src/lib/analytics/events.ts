import { createHash, randomUUID } from "node:crypto";
import { db } from "@/db";
import { analyticsEvents } from "@/db/schema";
import { isInternalEmail } from "./internal";

export type AnalyticsEventType =
  | "pageview"
  | "audit_started"
  | "audit_completed"
  | "signup"
  | "checkout_started"
  | "purchase";

/** Best-effort server-side event recording. Analytics failures never affect product requests. */
export async function recordAnalyticsEvent(input: {
  eventType: AnalyticsEventType;
  path: string;
  request?: Request;
  userId?: string | null;
  email?: string | null;
  locale?: string | null;
  metadata?: Record<string, unknown> | null;
}) {
  try {
    const headers = input.request?.headers;
    const ua = headers?.get("user-agent") ?? "server";
    const ip =
      headers?.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      headers?.get("x-real-ip") ??
      "unknown";
    const day = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    const visitorHash = createHash("sha256")
      .update(
        `${process.env.ANALYTICS_SALT || process.env.BETTER_AUTH_SECRET || "salt"}:${day}:${ip}:${ua}`
      )
      .digest("hex");
    await db.insert(analyticsEvents).values({
      id: randomUUID(),
      eventType: input.eventType,
      path: input.path,
      locale: input.locale ?? null,
      visitorHash,
      userId: input.userId ?? null,
      isInternal: isInternalEmail(input.email),
      metadata: input.metadata ?? null,
    });
  } catch {
    // Analytics must never block the primary request.
  }
}

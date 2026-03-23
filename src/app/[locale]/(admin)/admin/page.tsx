import { format, subDays } from "date-fns";
import { count, desc, eq, gte } from "drizzle-orm";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { db } from "@/db";
import { aiUsageLog } from "@/db/schema/ai";
import { user } from "@/db/schema/auth";
import { subscription } from "@/db/schema/subscriptions";
import { auth } from "@/lib/auth";

export const metadata: Metadata = { title: "Admin Overview" };

export default async function AdminOverviewPage() {
  const t = await getTranslations("admin");
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || session.user.role !== "admin") redirect("/dashboard");

  const thirtyDaysAgo = subDays(new Date(), 30);

  const [totalUsers, newUsers, activeSubs, totalRequests, monthRequests, recentUsage] =
    await Promise.all([
      db
        .select({ count: count() })
        .from(user)
        .then((r) => r[0].count),
      db
        .select({ count: count() })
        .from(user)
        .where(gte(user.createdAt, thirtyDaysAgo))
        .then((r) => r[0].count),
      db
        .select({ count: count() })
        .from(subscription)
        .where(eq(subscription.status, "active"))
        .then((r) => r[0].count),
      db
        .select({ count: count() })
        .from(aiUsageLog)
        .then((r) => r[0].count),
      db
        .select({ count: count() })
        .from(aiUsageLog)
        .where(gte(aiUsageLog.createdAt, thirtyDaysAgo))
        .then((r) => r[0].count),
      db.select().from(aiUsageLog).orderBy(desc(aiUsageLog.createdAt)).limit(15),
    ]);

  return (
    <div className="p-6 space-y-6">
      <div>
        <h2 className="text-xl font-bold">{t("overview")}</h2>
        <p className="text-muted-foreground mt-1">{t("lastDays")}</p>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">{t("totalUsers")}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{totalUsers}</p>
            <p className="text-xs text-muted-foreground mt-1">+{newUsers} {t("thisMonth")}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {t("activeSubscriptions")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{activeSubs}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">{t("aiRequests")}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{totalRequests}</p>
            <p className="text-xs text-muted-foreground mt-1">{monthRequests} {t("thisMonth")}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">{t("newUsers")}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{newUsers}</p>
            <p className="text-xs text-muted-foreground mt-1">{t("lastDays")}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("recentUsage")}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-lg border overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-muted/50">
                <tr>
                  <th className="text-left px-4 py-2 font-medium">{t("user")}</th>
                  <th className="text-left px-4 py-2 font-medium">{t("model")}</th>
                  <th className="text-left px-4 py-2 font-medium">{t("feature")}</th>
                  <th className="text-right px-4 py-2 font-medium">{t("creditsCharged")}</th>
                  <th className="text-right px-4 py-2 font-medium">{t("time")}</th>
                </tr>
              </thead>
              <tbody>
                {recentUsage.map((log) => (
                  <tr key={log.id} className="border-t hover:bg-muted/20">
                    <td className="px-4 py-2 font-mono text-xs text-muted-foreground">
                      {log.userId.slice(0, 8)}…
                    </td>
                    <td className="px-4 py-2">{log.model}</td>
                    <td className="px-4 py-2">
                      <Badge variant="secondary">{log.feature}</Badge>
                    </td>
                    <td className="px-4 py-2 text-right">{log.creditsCharged}</td>
                    <td className="px-4 py-2 text-right text-muted-foreground">
                      {format(log.createdAt, "MMM d, HH:mm")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

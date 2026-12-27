import { and, desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { GeoWorkspace } from "@/components/dashboard/geo-workspace";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { db } from "@/db";
import { creditAccount } from "@/db/schema/credits";
import { subscription } from "@/db/schema/subscriptions";
import { Link } from "@/i18n/navigation";
import { auth } from "@/lib/auth";
import { getUserSiteHistory } from "@/lib/geo-audit/reports";
import { expireProPasses } from "@/lib/payment/pro-pass";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const t = await getTranslations("dashboard");
  const locale = await getLocale();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");

  const [creditAcc] = await db
    .select()
    .from(creditAccount)
    .where(eq(creditAccount.userId, session.user.id));

  await expireProPasses();

  const [activeSub] = await db
    .select()
    .from(subscription)
    .where(and(eq(subscription.userId, session.user.id), eq(subscription.status, "active")))
    .orderBy(desc(subscription.currentPeriodEnd));

  const auditedSites = await getUserSiteHistory(session.user.id);

  return (
    <div className="mx-auto max-w-6xl p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold">{t("welcome", { name: session.user.name })}</h1>
        <p className="text-muted-foreground mt-1">{t("overview")}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3 mb-8">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {t("credits")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{creditAcc?.balance ?? 0}</p>
            <p className="text-xs text-muted-foreground mt-1">
              {t("earnedLifetime", { count: creditAcc?.lifetimeEarned ?? 0 })}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">{t("plan")}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold capitalize">
              {activeSub ? activeSub.planId : t("freePlan")}
            </p>
            {activeSub && (
              <Badge variant="secondary" className="mt-1 text-xs">
                {activeSub.status}
              </Badge>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {t("creditsUsed")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{creditAcc?.lifetimeSpent ?? 0}</p>
            <p className="text-xs text-muted-foreground mt-1">{t("allTime")}</p>
          </CardContent>
        </Card>
      </div>

      <GeoWorkspace
        sites={auditedSites}
        isPro={Boolean(activeSub)}
        credits={creditAcc?.balance ?? 0}
        locale={locale}
      />

      {!activeSub && (
        <div className="flex gap-4 mb-8">
          <Button variant="outline" asChild>
            <Link href="/pricing">{t("upgrade")}</Link>
          </Button>
        </div>
      )}
    </div>
  );
}

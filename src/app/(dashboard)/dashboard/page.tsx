import { auth } from "@/lib/auth";
import { db } from "@/db";
import { creditAccount } from "@/db/schema/credits";
import { subscription } from "@/db/schema/subscriptions";
import { aiUsageLog } from "@/db/schema/ai";
import { eq, desc, and, gte } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");

  const [creditAcc] = await db
    .select()
    .from(creditAccount)
    .where(eq(creditAccount.userId, session.user.id));

  const [activeSub] = await db
    .select()
    .from(subscription)
    .where(
      and(
        eq(subscription.userId, session.user.id),
        eq(subscription.status, "active")
      )
    );

  const recentUsage = await db
    .select()
    .from(aiUsageLog)
    .where(eq(aiUsageLog.userId, session.user.id))
    .orderBy(desc(aiUsageLog.createdAt))
    .limit(5);

  return (
    <div className="p-6 max-w-4xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Welcome back, {session.user.name}</h1>
        <p className="text-muted-foreground mt-1">Here&apos;s your account overview</p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3 mb-8">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Credits</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{creditAcc?.balance ?? 0}</p>
            <p className="text-xs text-muted-foreground mt-1">
              {creditAcc?.lifetimeEarned ?? 0} earned lifetime
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Plan</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold capitalize">
              {activeSub ? activeSub.planId : "Free"}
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
              Credits Used
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{creditAcc?.lifetimeSpent ?? 0}</p>
            <p className="text-xs text-muted-foreground mt-1">all time</p>
          </CardContent>
        </Card>
      </div>

      <div className="flex gap-4 mb-8">
        <Button asChild>
          <Link href="/ai/chat">Start AI Chat</Link>
        </Button>
        {!activeSub && (
          <Button variant="outline" asChild>
            <Link href="/pricing">Upgrade to Pro</Link>
          </Button>
        )}
      </div>

      {recentUsage.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent AI Usage</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {recentUsage.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between text-sm py-2 border-b last:border-0"
                >
                  <div>
                    <span className="font-medium">{log.model}</span>
                    <span className="text-muted-foreground ml-2">({log.feature})</span>
                  </div>
                  <div className="text-muted-foreground">
                    -{log.creditsCharged} credits
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

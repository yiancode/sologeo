import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getAdminDashboard } from "@/lib/analytics/admin-dashboard";
import { auth } from "@/lib/auth";
export const metadata: Metadata = { title: "Admin Overview" };
export default async function AdminOverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || session.user.role !== "admin") redirect("/dashboard");
  const t = await getTranslations("admin");
  const scope = (await searchParams).scope === "all" ? "all" : "external";
  const data = await getAdminDashboard(scope);
  const f = data.funnel;
  const rate = (a: number, b: number) => (a ? `${((b / a) * 100).toFixed(1)}%` : "0%");
  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold">{t("overview")}</h2>
          <p className="text-sm text-muted-foreground">{t("analyticsSubtitle")}</p>
        </div>
        <div className="flex gap-2">
          <a
            className={`rounded border px-3 py-1 text-sm ${scope === "external" ? "bg-primary text-primary-foreground" : ""}`}
            href="?scope=external"
          >
            {t("externalOnly")}
          </a>
          <a
            className={`rounded border px-3 py-1 text-sm ${scope === "all" ? "bg-primary text-primary-foreground" : ""}`}
            href="?scope=all"
          >
            {t("allTraffic")}
          </a>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-5">
        {[
          [t("visitors"), f.visitors],
          [t("audits"), f.audits],
          [t("signups"), f.signups],
          [t("checkouts"), f.checkouts],
          [t("paidOrders"), f.paidOrders],
        ].map(([label, val], i) => (
          <Card key={String(label)}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">{label}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{val}</div>
              <div className="text-xs text-muted-foreground">
                {i === 0
                  ? "—"
                  : rate(
                      Number([f.visitors, f.audits, f.signups, f.checkouts][i - 1]),
                      Number(val)
                    )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader>
            <CardTitle>{t("geoAudits")}</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">{data.geo.audits}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("deepScans")}</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">{data.geo.deepScans}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("competitorComparisons")}</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">{data.geo.comparisons}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("activeApiKeys")}</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">{data.geo.activeApiKeys}</CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{t("recentActivity")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {data.geo.recentActivity.length === 0 ? (
            <span className="text-muted-foreground">{t("noActivity")}</span>
          ) : (
            data.geo.recentActivity.map((item) => (
              <div className="flex justify-between border-b pb-2" key={item.id}>
                <span>{item.action}</span>
                <span className="text-muted-foreground">
                  {new Intl.DateTimeFormat("zh-CN", {
                    timeZone: "Asia/Shanghai",
                    dateStyle: "short",
                    timeStyle: "short",
                  }).format(item.createdAt)}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("dailyTrend")}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  {[
                    "date",
                    "pageviews",
                    "uniqueVisitors",
                    "geoAudits",
                    "signups",
                    "checkouts",
                    "paidOrders",
                    "netRevenue",
                  ].map((k) => (
                    <th className="px-2 py-2 text-left" key={k}>
                      {t(k)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.trend.map((r) => (
                  <tr className="border-b" key={r.date}>
                    <td className="px-2 py-2">{r.date}</td>
                    <td>{r.pageviews}</td>
                    <td>{r.visitors}</td>
                    <td>{r.audits}</td>
                    <td>{r.signups}</td>
                    <td>{r.checkouts}</td>
                    <td>{r.paidOrders}</td>
                    <td>${r.revenue.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("recentPayments")}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  {[
                    "paidAt",
                    "userEmail",
                    "plan",
                    "paymentMethod",
                    "amount",
                    "refunded",
                    "status",
                  ].map((k) => (
                    <th className="px-2 py-2 text-left" key={k}>
                      {t(k)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.payments.recent.map((p) => (
                  <tr className="border-b" key={p.id}>
                    <td className="px-2 py-2">
                      {p.paidAt
                        ? new Intl.DateTimeFormat("zh-CN", {
                            timeZone: "Asia/Shanghai",
                            dateStyle: "short",
                            timeStyle: "short",
                          }).format(p.paidAt)
                        : "—"}
                    </td>
                    <td>{data.users.find((u) => u.id === p.userId)?.email ?? "—"}</td>
                    <td>{p.planKey ?? "—"}</td>
                    <td>{p.paymentMethod ?? p.provider}</td>
                    <td>${(p.amountCents / 100).toFixed(2)}</td>
                    <td>${(p.refundedAmountCents / 100).toFixed(2)}</td>
                    <td>
                      <Badge variant="secondary">{p.status}</Badge>
                      {p.isInternal && <Badge className="ml-1">internal</Badge>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 text-sm text-muted-foreground">
            {t("grossRevenue")}: ${(data.payments.gross / 100).toFixed(2)} · {t("totalRefunded")}: $
            {(data.payments.refunded / 100).toFixed(2)} · {t("netRevenue")}: $
            {(data.payments.net / 100).toFixed(2)}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

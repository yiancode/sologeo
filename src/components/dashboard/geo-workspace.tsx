"use client";

import { Check, Clipboard, ExternalLink, Loader2, Plus, RotateCcw, Search, X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { FormEvent } from "react";
import { useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Link, useRouter } from "@/i18n/navigation";
import type { UserSiteHistory } from "@/lib/geo-audit/reports";
import { formatReportTime } from "@/lib/geo-audit/time";
import { buildMcpSnippets } from "@/lib/mcp/snippets";

type DeepScanView = {
  pages: Array<{ url: string; score: number; issues: unknown[] }>;
  averageScore: number;
  worstPages: Array<{ url: string; score: number; issues: unknown[] }>;
  topIssues: Array<{ category: string; message: string; count: number; deduction: number }>;
};
type Props = { sites: UserSiteHistory[]; isPro: boolean; credits: number; locale: string };

function normalizeUrl(value: string) {
  const trimmed = value.trim();
  return /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}
function withLocale(path: string, locale: string) {
  return locale === "en" ? path : `/${locale}${path}`;
}

function ActionError({ code, t }: { code: string; t: (key: string) => string }) {
  const message =
    code === "UNAUTHORIZED"
      ? t("unauthorizedError")
      : code === "INSUFFICIENT_CREDITS"
        ? t("insufficientCreditsError")
        : code === "CREDIT_SERVICE_UNAVAILABLE"
          ? t("creditServiceUnavailableError")
          : code === "INVALID_INPUT"
            ? t("invalidInputError")
            : code === "HOMEPAGE_FETCH_FAILED"
              ? t("homepageFetchError")
              : t("actionFailed");
  const needsAccount = [
    "UNAUTHORIZED",
    "INSUFFICIENT_CREDITS",
    "CREDIT_SERVICE_UNAVAILABLE",
  ].includes(code);
  return (
    <div className="text-xs text-destructive">
      <p>{message}</p>
      {needsAccount && (
        <p className="mt-1">
          <Link className="underline" href={code === "UNAUTHORIZED" ? "/sign-in" : "/pricing"}>
            {code === "UNAUTHORIZED" ? t("signInCta") : t("upgradeCta")}
          </Link>
          {code !== "UNAUTHORIZED" && (
            <>
              {" · "}
              <Link className="underline" href="/settings/billing">
                {t("buyCreditsCta")}
              </Link>
            </>
          )}
        </p>
      )}
    </div>
  );
}

function ActionForm({
  kind,
  endpoint,
  cost,
  sites,
  locale,
  onDeepScan,
  onCreditConsumed,
}: {
  kind: "quick" | "deep";
  endpoint: string;
  cost?: number;
  sites: UserSiteHistory[];
  locale: string;
  onDeepScan: (result: DeepScanView) => void;
  onCreditConsumed?: () => void;
}) {
  const t = useTranslations("dashboard");
  const [value, setValue] = useState(sites[0]?.url ?? "");
  const [busy, setBusy] = useState(false);
  const [errorCode, setErrorCode] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setErrorCode("");
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: normalizeUrl(value) }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(typeof data.code === "string" ? data.code : "ACTION_FAILED");
      if (kind === "deep") {
        onDeepScan(data as DeepScanView);
        onCreditConsumed?.();
      } else if (data.reportUrl) window.location.assign(withLocale(data.reportUrl, locale));
    } catch (error) {
      setErrorCode(error instanceof Error ? error.message : "ACTION_FAILED");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-2">
      <Input
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={t("domainPlaceholder")}
        required
      />
      <Button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-700" disabled={busy}>
        {busy ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        ) : (
          <Search className="mr-2 h-4 w-4" />
        )}
        {kind === "quick" ? t("quickAudit") : t("deepScan")}
        {cost ? ` · ${cost} ${t("creditsUnit")}` : ""}
      </Button>
      {errorCode && <ActionError code={errorCode} t={t} />}
    </form>
  );
}

function CompareForm({
  sites,
  locale,
  onCreditConsumed,
}: {
  sites: UserSiteHistory[];
  locale: string;
  onCreditConsumed?: () => void;
}) {
  const t = useTranslations("dashboard");
  const [target, setTarget] = useState(sites[0]?.url ?? "");
  const nextCompetitorId = useRef(1);
  const [competitors, setCompetitors] = useState([{ id: "competitor-0", value: "" }]);
  const [busy, setBusy] = useState(false);
  const [errorCode, setErrorCode] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setErrorCode("");
    try {
      const response = await fetch("/api/geo-audit/compare", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          target: normalizeUrl(target),
          competitors: competitors
            .filter(({ value }) => value)
            .map(({ value }) => normalizeUrl(value)),
        }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(typeof data.code === "string" ? data.code : "ACTION_FAILED");
      onCreditConsumed?.();
      if (data.shareUrl) window.location.assign(withLocale(data.shareUrl, locale));
    } catch (error) {
      setErrorCode(error instanceof Error ? error.message : "ACTION_FAILED");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-2">
      <Input
        value={target}
        onChange={(event) => setTarget(event.target.value)}
        placeholder={t("domainPlaceholder")}
        required
      />
      {competitors.map((competitor, index) => (
        <div className="flex gap-2" key={competitor.id}>
          <Input
            value={competitor.value}
            onChange={(event) =>
              setCompetitors((current) =>
                current.map((item, i) =>
                  i === index ? { ...item, value: event.target.value } : item
                )
              )
            }
            placeholder={t("competitorPlaceholder")}
            required
          />
          {competitors.length > 1 && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setCompetitors((current) => current.filter((_, i) => i !== index))}
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      ))}
      <div className="flex justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={competitors.length >= 3}
          onClick={() =>
            setCompetitors((current) => [
              ...current,
              { id: `competitor-${nextCompetitorId.current++}`, value: "" },
            ])
          }
        >
          <Plus className="mr-1 h-4 w-4" />
          {t("addCompetitor")}
        </Button>
        <Button type="submit" className="bg-emerald-600 hover:bg-emerald-700" disabled={busy}>
          {busy ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Search className="mr-2 h-4 w-4" />
          )}
          {t("compare")} · 15 {t("creditsUnit")}
        </Button>
      </div>
      {errorCode && <ActionError code={errorCode} t={t} />}
    </form>
  );
}

function DeepScanResult({ scan }: { scan: DeepScanView }) {
  const t = useTranslations("dashboard");
  return (
    <Card className="border-emerald-200/60 dark:border-emerald-900">
      <CardHeader>
        <CardTitle className="text-base">{t("deepScanResults")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm font-medium">{t("averageScore", { score: scan.averageScore })}</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b">
                <th className="p-2">{t("page")}</th>
                <th className="p-2">{t("score")}</th>
                <th className="p-2">{t("issues")}</th>
              </tr>
            </thead>
            <tbody>
              {scan.pages.map((page) => (
                <tr className="border-b last:border-0" key={page.url}>
                  <td className="max-w-md truncate p-2">{page.url}</td>
                  <td className="p-2 font-mono">{page.score}</td>
                  <td className="p-2">{page.issues.length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <h3 className="font-semibold">{t("worstPages")}</h3>
            <ul className="mt-2 space-y-1 text-sm">
              {scan.worstPages.map((page) => (
                <li className="flex justify-between gap-3" key={page.url}>
                  <span className="truncate">{page.url}</span>
                  <span className="font-mono">{page.score}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="font-semibold">{t("topIssues")}</h3>
            <ul className="mt-2 space-y-1 text-sm">
              {scan.topIssues.map((issue) => (
                <li key={`${issue.category}:${issue.message}`}>
                  <span className="font-medium">{issue.count}×</span> {issue.message}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export function GeoWorkspace({ sites, isPro, credits, locale }: Props) {
  const t = useTranslations("dashboard");
  const router = useRouter();
  const [copied, setCopied] = useState("");
  const [scan, setScan] = useState<DeepScanView>();
  const [reauditBusy, setReauditBusy] = useState<Record<string, boolean>>({});
  const [reauditErrors, setReauditErrors] = useState<Record<string, string>>({});
  const snippets = buildMcpSnippets();
  async function reaudit(siteKey: string, url: string) {
    setReauditBusy((current) => ({ ...current, [siteKey]: true }));
    setReauditErrors((current) => ({ ...current, [siteKey]: "" }));
    try {
      const response = await fetch("/api/geo-audit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: normalizeUrl(url) }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(typeof data.code === "string" ? data.code : "ACTION_FAILED");
      }
      router.refresh();
    } catch (error) {
      setReauditErrors((current) => ({
        ...current,
        [siteKey]: error instanceof Error ? error.message : "ACTION_FAILED",
      }));
    } finally {
      setReauditBusy((current) => ({ ...current, [siteKey]: false }));
    }
  }
  return (
    <div className="space-y-6">
      <Card className="border-emerald-200/60 bg-emerald-50/30 dark:border-emerald-900 dark:bg-emerald-950/20">
        <CardHeader>
          <CardTitle className="text-base">{t("quickActions")}</CardTitle>
          <p className="text-sm text-muted-foreground">{t("quickActionsHint")}</p>
        </CardHeader>
        <CardContent>
          <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
            <Badge variant={isPro ? "default" : "secondary"}>
              {isPro ? t("proStatus") : t("freeStatus")}
            </Badge>
            <span className="text-muted-foreground">
              {t("creditsRemaining", { count: credits })}
            </span>
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <ActionForm
              kind="quick"
              endpoint="/api/geo-audit"
              sites={sites}
              locale={locale}
              onDeepScan={setScan}
            />
            <ActionForm
              kind="deep"
              endpoint="/api/geo-audit/deep-scan"
              cost={20}
              sites={sites}
              locale={locale}
              onDeepScan={setScan}
              onCreditConsumed={() => router.refresh()}
            />
            <CompareForm sites={sites} locale={locale} onCreditConsumed={() => router.refresh()} />
          </div>
        </CardContent>
      </Card>
      {scan && <DeepScanResult scan={scan} />}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("mcpSetup")}</CardTitle>
          <p className="text-sm text-muted-foreground">{t("mcpSetupHint")}</p>
        </CardHeader>
        <CardContent className="space-y-3">
          {snippets.map((snippet) => (
            <div key={snippet.name} className="rounded-md border bg-muted/30 p-3">
              <div className="mb-2 flex items-center justify-between text-sm font-medium">
                <span>{snippet.name}</span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    void navigator.clipboard.writeText(snippet.value);
                    setCopied(snippet.name);
                  }}
                >
                  <span className="sr-only">{t("copy")}</span>
                  {copied === snippet.name ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <Clipboard className="h-4 w-4" />
                  )}
                </Button>
              </div>
              <code className="block whitespace-pre-wrap break-all text-xs text-muted-foreground">
                {snippet.value}
              </code>
            </div>
          ))}
          <Button variant="outline" asChild>
            <Link href="/settings/api-keys">
              {t("manageApiKeys")} <ExternalLink className="ml-2 h-4 w-4" />
            </Link>
          </Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("auditedSites")}</CardTitle>
          <p className="text-sm text-muted-foreground">{t("auditedSitesHint")}</p>
        </CardHeader>
        <CardContent>
          {sites.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("noAuditedSites")}</p>
          ) : (
            <div className="space-y-3">
              {sites.map((site) => (
                <div
                  key={site.domain}
                  className="flex flex-col gap-3 rounded-md border p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="font-medium">{site.domain}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatReportTime(new Date(site.createdAt), locale)} · {t("score")}:{" "}
                      {site.score}
                      {site.delta === null ? "" : ` (${site.delta > 0 ? "+" : ""}${site.delta})`}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" asChild>
                        <Link href={`/reports/${encodeURIComponent(site.domain)}`}>
                          {t("viewReport")}
                        </Link>
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={Boolean(reauditBusy[site.domain])}
                        onClick={() => {
                          void reaudit(site.domain, site.url);
                        }}
                      >
                        {reauditBusy[site.domain] ? (
                          <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                        ) : (
                          <RotateCcw className="mr-1 h-3 w-3" />
                        )}
                        {t("reaudit")}
                      </Button>
                    </div>
                    {reauditErrors[site.domain] && (
                      <ActionError code={reauditErrors[site.domain]} t={t} />
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

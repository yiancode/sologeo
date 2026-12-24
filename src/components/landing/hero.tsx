"use client";
import { ArrowRight, Check, Github, Globe, Radar } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { siteConfig } from "@/config/site.config";
import { Link, useRouter } from "@/i18n/navigation";

const checks = [
  ["crawl", 30, "robotsRule"],
  ["llms.txt", 25, "llmsRule"],
  ["JSON-LD", 20, "jsonRule"],
  ["meta", 25, "metaRule"],
] as const;
export function Hero() {
  const t = useTranslations("landing");
  const router = useRouter();
  const [url, setUrl] = useState("");
  const label = (key: string) => (key === "crawl" || key === "meta" ? t(key) : key);
  return (
    <>
      <section className="geo-grid">
        <div className="geo-wrap geo-split">
          <div>
            <span className="geo-tag">
              <Radar size={20} /> {siteConfig.name} / GEO
            </span>
            <h1>
              {t("heroTitle")} <em>{t("heroLine")}</em>
            </h1>
            <p>{t("heroSubtitle")}</p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const value = url.trim();
                const target = /^https?:\/\//i.test(value) ? value : `https://${value}`;
                router.push(value ? `/audit?url=${encodeURIComponent(target)}` : "/audit");
              }}
            >
              <Globe size={19} aria-hidden />
              <input
                type="text"
                inputMode="url"
                autoCapitalize="none"
                spellCheck={false}
                aria-label={t("field")}
                placeholder="example.com"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
              />
              <button type="submit">
                {t("heroCta")} <ArrowRight size={17} />
              </button>
            </form>
            <div className="geo-samples">
              {t("sample")}{" "}
              {["geo.ai80.vip", "example.com"].map((domain) => (
                <button type="button" key={domain} onClick={() => setUrl(domain)}>
                  {domain}
                </button>
              ))}
              <a href={siteConfig.landing.hero.ctaSecondary.href}>
                <Github size={15} />
                GitHub
              </a>
            </div>
            <Link className="geo-live-sample" href="/reports/geo.ai80.vip">
              {t("liveSampleReport")}
            </Link>
          </div>
          <article className="geo-report">
            <div className="geo-row">
              <strong>geo.ai80.vip</strong>
              <small>{t("report")}</small>
            </div>
            <div className="geo-meters">
              <div className="geo-ring">
                <b>A</b>100/100
              </div>
              <div>
                {checks.map(([key, n]) => (
                  <div key={key}>
                    <div className="geo-row">
                      {label(key)}
                      <code>
                        {n}/{n}
                      </code>
                    </div>
                    <div className="geo-bar" />
                  </div>
                ))}
              </div>
            </div>
            <small>{t("bots")}</small>
            <div className="geo-bots">
              {["GPTBot", "OAI-SearchBot", "ClaudeBot", "PerplexityBot"].map((bot) => (
                <span key={bot}>
                  <Check size={13} aria-hidden />
                  {bot}
                  <span className="sr-only"> {t("allowed")}</span>
                </span>
              ))}
            </div>
          </article>
        </div>
      </section>
      <section id="features" className="geo-wrap">
        <small>01 / {t("rubric")}</small>
        <h2>{t("scoreTitle")}</h2>
        <div className="geo-scale">
          {checks.map(([key, n, rule]) => (
            <article key={key}>
              <b>{n}</b>
              <h3>{label(key)}</h3>
              <p>{t(rule)}</p>
            </article>
          ))}
        </div>
        <div className="geo-grades">
          {["A ≥90", "B ≥80", "C ≥70", "D ≥60", "F <60"].map((g) => (
            <code key={g}>{g}</code>
          ))}
        </div>
        <p>
          {t("history")} <code>/reports/[domain]</code>
        </p>
      </section>
    </>
  );
}

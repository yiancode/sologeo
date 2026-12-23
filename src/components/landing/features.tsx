import { ArrowRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { generatePatches } from "@/lib/geo-audit/patches";
import { PatchTabs } from "./patch-tabs";

export async function Features() {
  const t = await getTranslations("landing");
  const base = "https://geo.ai80.vip";
  const patches = generatePatches(base);
  const graph = JSON.parse(patches.jsonLd);
  graph["@graph"] = graph["@graph"].filter(
    (item: Record<string, string>) => item["@type"] !== "FAQPage"
  );
  const metadata = `export const metadata = {
  alternates: {
    canonical: "${base}",
    languages: {
      en: "${base}",
      zh: "${base}/zh",
      "x-default": "${base}"
    }
  }
};`;
  return (
    <>
      <section className="geo-wrap geo-split geo-fixes">
        <div>
          <small>02 / {t("fix")}</small>
          <h2>{t("patchTitle")}</h2>
          <p>{t("patchBody")}</p>
        </div>
        <PatchTabs
          samples={[patches.robots, patches.llms, JSON.stringify(graph, null, 2), metadata]}
        />
      </section>
      <section className="geo-agent">
        <div className="geo-wrap geo-split">
          <div>
            <small>03 / MCP</small>
            <h2>{t("agent")}</h2>
            <p>{t("connect")}</p>
            <Link href="/docs/mcp-server">
              {t("mcpGuide")} <ArrowRight size={16} />
            </Link>
          </div>
          <div>
            <pre>
              POST {base}/api/mcp{"\n"}Authorization: Bearer YOUR_API_KEY
            </pre>
            {[
              ["audit_site_geo", "auditTool"],
              ["generate_llms_txt", "draftTool"],
              ["get_account_credits", "balanceTool"],
            ].map(([name, key]) => (
              <div className="geo-row" key={name}>
                <code>{name}</code>
                {t(key)}
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

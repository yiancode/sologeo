import { z } from "zod";
import { siteConfig } from "@/config/site.config";
import { db } from "@/db";
import { geoComparisons } from "@/db/schema";
import { type CreditHold, getBalance, holdCredits, settleCredits } from "@/lib/ai/credits";
import { auditSite } from "@/lib/geo-audit";
import { GEO_COMPARE_COST, runComparison } from "@/lib/geo-audit/compare";
import { generateFixKit } from "@/lib/geo-audit/fix-kit";
import { generatePatches } from "@/lib/geo-audit/patches";
import { normalizeDomain, saveGeoAuditReport } from "@/lib/geo-audit/reports";
import { listOrganizations } from "@/lib/organizations";
import { type McpServer, type McpTool, ToolError } from "./protocol";

export interface McpContext {
  userId: string;
}

/** Define a tool from a Zod schema, which both documents and validates its arguments. */
function defineTool<Schema extends z.ZodType>(tool: {
  name: string;
  title: string;
  description: string;
  input: Schema;
  annotations: Record<string, boolean>;
  run(input: z.output<Schema>, context: McpContext): Promise<Record<string, unknown>>;
}): McpTool<McpContext> {
  const { input, run, ...definition } = tool;
  const { $schema: _, ...inputSchema } = z.toJSONSchema(input, { io: "input" });
  return {
    ...definition,
    inputSchema,
    call(args, context) {
      const parsed = input.safeParse(args);
      if (!parsed.success) {
        throw new ToolError(`Invalid arguments: ${z.prettifyError(parsed.error)}`);
      }
      return run(parsed.data, context);
    },
  };
}

const READ_ONLY = { readOnlyHint: true, openWorldHint: false };

function normalizeMcpUrl(value: string) {
  const trimmed = value.trim();
  const url = /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    new URL(url);
  } catch {
    throw new ToolError("Invalid URL. Provide a public HTTP or HTTPS domain.");
  }
  return url;
}

async function auditAndSave(url: string, userId: string) {
  const result = await auditSite(normalizeMcpUrl(url));
  const saved = await saveGeoAuditReport(result, userId);
  return {
    result,
    reportUrl: saved ? `${siteConfig.url}/reports/${encodeURIComponent(saved.domain)}` : null,
  };
}

export const mcpServer: McpServer<McpContext> = {
  info: { name: siteConfig.name.toLowerCase(), title: siteConfig.name, version: "1.0.0" },
  instructions:
    `Access to ${siteConfig.name}'s GEO audit, tailored Fix Kit, llms.txt generation, and ` +
    "competitor comparison tools. Audits and Fix Kits are free; compare_sites_geo uses 15 credits.",

  tools: [
    defineTool({
      name: "audit_site_geo",
      title: "Audit site GEO",
      description:
        "Run a 100-point GEO audit with AI crawler access, JSON-LD validation, and raw HTML visibility checks. Free.",
      input: z.strictObject({ url: z.string().min(1) }),
      annotations: READ_ONLY,
      run: async ({ url }, { userId }) => {
        const { result, reportUrl } = await auditAndSave(url, userId);
        return { ...result, reportUrl, persisted: reportUrl !== null };
      },
    }),
    defineTool({
      name: "get_geo_fix_patches",
      title: "Get GEO Fix Kit",
      description:
        "Audit a site and return its tailored robots.txt, llms.txt, JSON-LD, metadata patches, and coding prompt. Free.",
      input: z.strictObject({ url: z.string().min(1) }),
      annotations: READ_ONLY,
      run: async ({ url }, { userId }) => {
        const { result, reportUrl } = await auditAndSave(url, userId);
        return { kit: generateFixKit(result), reportUrl, persisted: reportUrl !== null };
      },
    }),
    defineTool({
      name: "compare_sites_geo",
      title: "Compare site GEO",
      description:
        "Compare a target with 1–3 competitors across every GEO dimension for 15 credits.",
      input: z.strictObject({
        target: z.string().min(1),
        competitors: z.array(z.string().min(1)).min(1).max(3),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
      run: async ({ target, competitors }, { userId }) => {
        const normalizedTarget = normalizeMcpUrl(target);
        const normalizedCompetitors = competitors.map(normalizeMcpUrl);
        let hold: CreditHold;
        try {
          hold = await holdCredits(userId, GEO_COMPARE_COST, "GEO competitor comparison");
        } catch (error) {
          if (error instanceof Error && error.message.startsWith("Insufficient credits")) {
            throw new ToolError(
              `Insufficient credits. compare_sites_geo requires ${GEO_COMPARE_COST} credits.`
            );
          }
          throw new ToolError("Credit service unavailable. No credits were charged.");
        }
        let charged = false;
        try {
          const result = await Promise.race([
            runComparison(normalizedTarget, normalizedCompetitors),
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error("Comparison timed out")), 60_000)
            ),
          ]);
          const id = crypto.randomUUID();
          if (process.env.DATABASE_URL)
            await db.insert(geoComparisons).values({
              id,
              userId,
              targetDomain: normalizeDomain(normalizedTarget) ?? normalizedTarget,
              result: { ...result, id },
            });
          await settleCredits(hold, GEO_COMPARE_COST, "GEO comparison completed");
          charged = true;
          return {
            ...result,
            id,
            cost: GEO_COMPARE_COST,
            shareUrl: `${siteConfig.url}/reports/compare/${id}`,
          };
        } catch (error) {
          if (!charged) await settleCredits(hold, 0, "Refund for failed GEO comparison");
          if (error instanceof ToolError) throw error;
          throw new ToolError("Comparison failed. The 15 credits were refunded.");
        }
      },
    }),
    defineTool({
      name: "generate_llms_txt",
      title: "Generate llms.txt",
      description:
        "Generate bilingual llms.txt drafts, using audited page metadata when a URL is provided.",
      input: z.strictObject({ url: z.string().min(1).optional() }),
      annotations: READ_ONLY,
      run: async ({ url }) => {
        const p = url ? (await auditSite(normalizeMcpUrl(url))).patches : generatePatches();
        return { llms: p.llms, llms_full: p.llmsFull };
      },
    }),
    defineTool({
      name: "get_account_credits",
      title: "Get account credits",
      description: "Get the current credit balance of the authenticated user.",
      input: z.strictObject({}),
      annotations: READ_ONLY,
      run: async (_, { userId }) => ({ balance: await getBalance(userId) }),
    }),
    defineTool({
      name: "list_organizations",
      title: "List workspaces",
      description: "List the workspaces the authenticated user belongs to, with their role.",
      input: z.strictObject({}),
      annotations: READ_ONLY,
      run: async (_, { userId }) => ({
        organizations: (await listOrganizations(userId)).map(({ id, name, slug, role }) => ({
          id,
          name,
          slug,
          role,
        })),
      }),
    }),
  ],

  resources: [
    {
      uri: "sologeo://account",
      name: "account",
      title: "Account",
      description: "Credit balance and workspaces of the authenticated user",
      mimeType: "application/json",
      read: async ({ userId }) => {
        const [balance, organizations] = await Promise.all([
          getBalance(userId),
          listOrganizations(userId),
        ]);
        return JSON.stringify({ balance, organizations });
      },
    },
    {
      uri: "sologeo://plans",
      name: "plans",
      title: "Plans",
      description: "Subscription plans and credit packs",
      mimeType: "application/json",
      read: async () =>
        JSON.stringify({
          plans: siteConfig.plans.map(({ key, name, monthlyPrice, yearlyPrice, credits }) => ({
            key,
            name,
            monthlyPrice,
            yearlyPrice,
            creditsPerMonth: credits,
          })),
          // Every new account gets these once; there is no recurring free grant
          signupCredits: siteConfig.auth.newUserCredits,
          creditPacks: siteConfig.creditPacks.map(({ key, credits, price }) => ({
            key,
            credits,
            price,
          })),
        }),
    },
  ],
};

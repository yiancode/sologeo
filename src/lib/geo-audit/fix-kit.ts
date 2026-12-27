import type { GeoAuditResult } from "./index";

export type FixKit = Record<string, string> & { prompt: string };
export function generateFixKit(result: GeoAuditResult): FixKit {
  const patches = result.patches as Record<string, unknown>;
  const missing = result.jsonLd?.missingTypes ?? [];
  const jsonLd = missing.length
    ? `${String(patches.jsonLd ?? "")}\n\nMissing types to add: ${missing.join(", ")}`
    : String(patches.jsonLd ?? "");
  const failing =
    result.issues.map((issue) => `- ${issue.category}: ${issue.message}`).join("\n") ||
    "- No failing checks detected";
  return {
    "llms.txt": String(patches.llmsFull ?? patches.llms ?? ""),
    "robots.txt": String(patches.robots ?? ""),
    "json-ld.json": jsonLd,
    "head-meta.html": String(patches.metadata ?? ""),
    prompt: `Improve GEO for ${result.url}. Apply the following exact fixes, preserve existing behavior, and add tests.\n${failing}\n\nValidate robots.txt, llms.txt, JSON-LD, metadata, AI crawler access, and server-rendered HTML after editing.`,
  };
}

export function previewFixKit(result: GeoAuditResult): { preview: string } {
  const kit = generateFixKit(result);
  const first = result.issues[0]?.category;
  const key =
    first === "llms"
      ? "llms.txt"
      : first === "structuredData"
        ? "json-ld.json"
        : first === "metadata"
          ? "head-meta.html"
          : "robots.txt";
  // Anonymous users receive one generated artifact as a teaser. The full
  // coding prompt contains every failing check and is reserved for the kit.
  return { preview: kit[key] };
}

export const GEO_BOTS = [
  "GPTBot",
  "OAI-SearchBot",
  "ClaudeBot",
  "PerplexityBot",
  "Google-Extended",
] as const;

export type GeoBot = (typeof GEO_BOTS)[number];
export type BotStatus = "allow" | "block" | "unspecified";
export type BotMatchSource = "specific" | "fallback" | "none";
export type BotRuleResult = { status: BotStatus; source: BotMatchSource };
export type CrawlerBreakdown = {
  bots: Record<GeoBot, BotRuleResult>;
  fallback: BotRuleResult;
};

type Rule = { kind: "allow" | "disallow"; pattern: string };
type Group = { agents: string[]; rules: Rule[] };

function ruleRegex(pattern: string) {
  let source = "";
  for (let i = 0; i < pattern.length; i++) {
    const char = pattern[i];
    if (char === "*") source += ".*";
    else if (char === "$" && i === pattern.length - 1) source += "$";
    else source += /[\\^$+?.()|{}[\]]/.test(char) ? `\\${char}` : char;
  }
  return new RegExp(`^${source}`, "i");
}

function matches(pattern: string, path: string) {
  return pattern ? ruleRegex(pattern).test(path) : false;
}

function parseGroups(input: string): Group[] {
  const groups: Group[] = [];
  let current: Group | null = null;
  let hasRule = false;
  for (const rawLine of input.split(/\r?\n/)) {
    const line = rawLine.replace(/\s*#.*$/, "").trim();
    if (!line) {
      if (current && hasRule) groups.push(current);
      current = null;
      hasRule = false;
      continue;
    }
    const separator = line.indexOf(":");
    if (separator < 0) continue;
    const directive = line.slice(0, separator).trim().toLowerCase();
    const value = line.slice(separator + 1).trim();
    if (directive === "user-agent") {
      if (!current || hasRule) {
        if (current && hasRule) groups.push(current);
        current = { agents: [], rules: [] };
        hasRule = false;
      }
      if (value) current.agents.push(value.toLowerCase());
    } else if ((directive === "allow" || directive === "disallow") && current) {
      current.rules.push({ kind: directive, pattern: value });
      hasRule = true;
    }
  }
  if (current && hasRule) groups.push(current);
  return groups;
}

function evaluate(groups: Group[], bot: string, path = "/"): BotRuleResult {
  const lowerBot = bot.toLowerCase();
  const candidates = groups.filter((group) =>
    group.agents.some((agent) => agent === "*" || lowerBot.includes(agent))
  );
  const specific = candidates.filter((group) => !group.agents.includes("*"));
  const matchingSpecific = specific.flatMap((group) =>
    group.agents.filter((agent) => lowerBot.includes(agent)).map((agent) => ({ group, agent }))
  );
  const bestAgentLength = matchingSpecific.length
    ? Math.max(...matchingSpecific.map(({ agent }) => agent.length))
    : 0;
  const selected = matchingSpecific.length
    ? matchingSpecific
        .filter(({ agent }) => agent.length === bestAgentLength)
        .map(({ group }) => group)
    : candidates.filter((group) => group.agents.includes("*"));
  const source: BotMatchSource = matchingSpecific.length
    ? "specific"
    : selected.length
      ? "fallback"
      : "none";
  if (!selected.length) return { status: "unspecified", source };
  const rules = selected
    .flatMap((group) => group.rules)
    .filter((rule) => matches(rule.pattern, path));
  if (!rules.length) return { status: "unspecified", source };
  const bestLength = Math.max(...rules.map((rule) => rule.pattern.length));
  const best = rules.filter((rule) => rule.pattern.length === bestLength);
  return { status: best.some((rule) => rule.kind === "allow") ? "allow" : "block", source };
}

export function parseRobotsTxt(input: string): CrawlerBreakdown {
  const groups = parseGroups(input);
  const fallback = evaluate(groups, "*", "/");
  const bots = Object.fromEntries(
    GEO_BOTS.map((bot) => [bot, evaluate(groups, bot, "/")])
  ) as Record<GeoBot, BotRuleResult>;
  return { bots, fallback };
}

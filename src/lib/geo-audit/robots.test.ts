import assert from "node:assert/strict";
import test from "node:test";
import { parseRobotsTxt } from "./robots";

test("robots parser applies grouped agents, fallback, specificity, and allow tie precedence", () => {
  const result = parseRobotsTxt(`
User-agent: *
Disallow: /

User-agent: GPTBot
User-agent: OAI-SearchBot
Allow: /
Disallow: /private

User-agent: ClaudeBot
Disallow: /
Allow: /public
`);
  assert.equal(result.fallback.status, "block");
  assert.equal(result.bots.GPTBot.status, "allow");
  assert.equal(result.bots["OAI-SearchBot"].status, "allow");
  assert.equal(result.bots.ClaudeBot.status, "block");
  assert.equal(result.bots.PerplexityBot.status, "block");
  assert.equal(result.bots["Google-Extended"].source, "fallback");
});

test("robots parser supports wildcard and end-of-path rules", () => {
  const result = parseRobotsTxt("User-agent: *\nDisallow: /*.json$\nAllow: /");
  assert.equal(result.fallback.status, "allow");
});

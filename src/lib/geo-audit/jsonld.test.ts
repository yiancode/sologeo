import assert from "node:assert/strict";
import test from "node:test";
import { createTranslator } from "next-intl";
import en from "@/i18n/locales/en.json";
import zh from "@/i18n/locales/zh.json";
import { analyzeJsonLd, formatJsonLdTypes } from "./jsonld";

test("JSON-LD parser counts valid and invalid blocks and reads graph types", () => {
  const result = analyzeJsonLd(`
    <script type="application/ld+json">{"@type":["Organization","WebSite"]}</script>
    <script type="application/ld+json">{"@graph":[{"@type":"Article"},{"@type":"Product"}]}</script>
    <script type="application/ld+json">{broken}</script>
  `);
  assert.equal(result.totalBlocks, 3);
  assert.equal(result.validBlocks, 2);
  assert.equal(result.invalidBlocks, 1);
  assert.deepEqual(result.types, ["Article", "Organization", "Product", "WebSite"]);
  assert.ok(result.missingTypes.includes("FAQPage"));
  assert.equal(result.missingTypes.length, 1);
});

test("JSON-LD coverage accepts any primary entity type", () => {
  const result = analyzeJsonLd(`
    <script type="application/ld+json">{"@type":"Organization"}</script>
    <script type="application/ld+json">{"@type":"WebSite"}</script>
    <script type="application/ld+json">{"@type":"Service"}</script>
    <script type="application/ld+json">{"@type":"FAQPage"}</script>
  `);

  assert.deepEqual(result.missingTypes, []);
});

test("JSON-LD reports one primary entity recommendation instead of every option", () => {
  const result = analyzeJsonLd(`
    <script type="application/ld+json">{"@type":"Organization"}</script>
    <script type="application/ld+json">{"@type":"WebSite"}</script>
    <script type="application/ld+json">{"@type":"FAQPage"}</script>
  `);

  assert.deepEqual(result.missingTypes, [
    "SoftwareApplication/WebApplication/Product/Service/LocalBusiness/Article/BlogPosting",
  ]);
});

test("saved JSON-LD types are interpolated in both report locales", () => {
  const types = ["Organization", "WebSite"];
  const english = createTranslator({ locale: "en", messages: en.audit });
  const chinese = createTranslator({ locale: "zh", messages: zh.audit });
  assert.equal(formatJsonLdTypes(english, types), "Detected types: Organization, WebSite");
  assert.equal(formatJsonLdTypes(chinese, types), "检测到的类型：Organization, WebSite");
  assert.equal(formatJsonLdTypes(english, []), "Detected types: none");
  assert.equal(formatJsonLdTypes(chinese, undefined), "检测到的类型：无");
});

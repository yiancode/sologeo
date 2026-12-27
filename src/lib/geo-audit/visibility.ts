export type HtmlVisibilityAnalysis = {
  textLength: number;
  h1Count: number;
  h2Count: number;
  csrShell: boolean;
};

function removeBlocks(html: string) {
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|nav|header|footer)\b[^>]*>[\s\S]*?<\/\1>/gi, " ");
}

export function analyzeHtmlVisibility(html: string): HtmlVisibilityAnalysis {
  const withoutBoilerplate = removeBlocks(html);
  const text = withoutBoilerplate
    .replace(/<[^>]+>/g, " ")
    .replace(/&(?:nbsp|amp|lt|gt|quot|#39);/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  const shell = /<div\b[^>]*\bid=["'](?:root|app|__next)["'][^>]*>\s*<\/div>/i.test(html);
  return {
    textLength: text.length,
    h1Count: (withoutBoilerplate.match(/<h1\b[^>]*>/gi) || []).length,
    h2Count: (withoutBoilerplate.match(/<h2\b[^>]*>/gi) || []).length,
    csrShell: shell && text.length < 200,
  };
}

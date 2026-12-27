export const MCP_ENDPOINT = "https://geo.ai80.vip/api/mcp";

export type McpSnippet = { name: "Cursor" | "Claude Code" | "Codex CLI"; value: string };

export function buildMcpSnippets(apiKey = "YOUR_API_KEY"): McpSnippet[] {
  const key = apiKey || "YOUR_API_KEY";
  return [
    {
      name: "Cursor",
      value: JSON.stringify(
        {
          mcpServers: {
            SoloGEO: { url: MCP_ENDPOINT, headers: { Authorization: `Bearer ${key}` } },
          },
        },
        null,
        2
      ),
    },
    {
      name: "Claude Code",
      value: `claude mcp add --transport http SoloGEO ${MCP_ENDPOINT} --header "Authorization: Bearer ${key}"`,
    },
    {
      name: "Codex CLI",
      value: `codex mcp add SoloGEO --url ${MCP_ENDPOINT}\n\n# Add the API key to ~/.codex/config.toml\n[mcp_servers.SoloGEO]\nurl = "${MCP_ENDPOINT}"\nhttp_headers = { Authorization = "Bearer ${key}" }`,
    },
  ];
}

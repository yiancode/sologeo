# SoloGEO

[English](README.md) · [官网](https://geo.ai80.vip) · [源码](https://github.com/yiancode/sologeo) · [使用文档](https://geo.ai80.vip/zh/docs)

SoloGEO 帮你检查爬虫和 AI 助手能从公开网页中读到哪些信息。输入网址[免费体检](https://geo.ai80.vip/zh/audit)，对照问题列表选择补丁，发布后用同一个网址复测。

## 评分规则

| 检查项 | 分值 |
| --- | ---: |
| robots.txt 声明站点地图，并提到 GPTBot、Googlebot 或 Bingbot 中的至少一个 | 15 |
| sitemap.xml 包含 `<loc>` | 15 |
| llms.txt 超过 20 个字符 | 25 |
| 至少有一段可解析的 JSON-LD | 20 |
| 页面标题和描述标签齐全 | 25 |

体检按固定规则计分，分数无法预测 AI 引用情况。[修复补丁](https://geo.ai80.vip/zh/docs/fix-patches)涵盖 robots.txt、llms.txt、llms-full.txt、JSON-LD，以及 Next.js 的 canonical 和 hreflang 配置。发布前请替换示例内容，核对爬虫访问权限。

## 接口与智能体

```sh
curl -X POST https://geo.ai80.vip/api/geo-audit \
  -H 'Content-Type: application/json' \
  -d '{"url":"https://geo.ai80.vip"}'
```

公开接口有请求频率限制和 SSRF 防护。请只提交可公开的网址。若 `persisted` 为真，打开 `reportUrl` 即可查看公开的域名报告。报告最多展示十条记录，从第二条起显示与上次的分差。

[接入 MCP](https://geo.ai80.vip/zh/docs/mcp-server) 时，先[创建 API 密钥](https://geo.ai80.vip/zh/settings/api-keys)，再用 Streamable HTTP 连接 `https://geo.ai80.vip/api/mcp`。所有工具都需要 Bearer 认证。可以用 `audit_site_geo` 免费体检、用 `generate_llms_txt` 生成草稿、用 `get_account_credits` 查余额。MCP 体检不保存报告。

## 本地开发

项目使用 Next.js 15、TypeScript 和 next-intl。体检逻辑位于 `src/lib/geo-audit`，Velite 从 `content/docs` 和 `content/blog` 读取中英成对的 MDX 文件。

运行 `pnpm install` 安装依赖，参考 `.env.example` 配置本地环境。保存报告需要 PostgreSQL，账号功能需要 Better Auth 密钥。用 `pnpm dev` 启动开发服务。修改后运行 `pnpm typecheck`、`pnpm lint`、`pnpm test` 和 `pnpm build` 验证。

[套餐价格](https://geo.ai80.vip/zh/pricing) · [联系支持](mailto:support@ai80.vip)

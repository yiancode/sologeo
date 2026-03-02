# SoloSaaS

专为独立开发者和 AI 编程玩家打造的开箱即用 AI SaaS 模板。

## 功能特性

- **认证系统** - GitHub/Google/LinuxDo/微信扫码 + Email/Password（Better Auth）
- **支付集成** - Stripe + Creem，支持订阅、一次性购买、积分包，Stripe CNY 通道（微信/支付宝）
- **积分系统** - FIFO 批次消耗，过期管理，精确账务记录
- **AI 多模型** - OpenAI/Anthropic/Google/DeepSeek/Groq/Together/OpenRouter（Vercel AI SDK）
- **国际化** - 中文/英文，next-intl
- **管理后台** - 用户管理、积分发放、角色权限
- **配置驱动** - 修改 `config/site.config.ts` 即可定制整个产品
- **暗色模式** - 完整支持
- **响应式设计** - Mobile-first

## 技术栈

| 层次 | 选型 |
|---|---|
| 框架 | Next.js 15 (App Router) + React 19 + TypeScript |
| 样式 | Tailwind CSS 4 + shadcn/ui |
| 认证 | Better Auth |
| 数据库 | Drizzle ORM + PostgreSQL |
| 支付 | Stripe + Creem |
| AI | Vercel AI SDK（多模型）|
| 邮件 | Resend |
| 国际化 | next-intl |

## 快速开始

### 1. 克隆仓库

```bash
git clone https://github.com/your-username/solosass-template
cd solosass-template
```

### 2. 安装依赖

```bash
pnpm install
```

### 3. 配置环境变量

```bash
cp .env.example .env.local
```

编辑 `.env.local`，至少填写：
- `DATABASE_URL` - PostgreSQL 连接字符串（推荐用 [Neon](https://neon.tech/) 或 [Supabase](https://supabase.com/)）
- `BETTER_AUTH_SECRET` - 运行 `openssl rand -base64 32` 生成
- `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` - [创建 GitHub OAuth App](https://github.com/settings/applications/new)

### 4. 初始化数据库

```bash
pnpm db:push
```

### 5. 启动开发服务器

```bash
pnpm dev
```

访问 [http://localhost:3000](http://localhost:3000)

## 目录结构

```
src/
├── app/                    # Next.js App Router
│   ├── (auth)/             # 认证页面（无 header）
│   ├── (marketing)/        # 落地页（含 header/footer）
│   ├── (dashboard)/        # 用户面板（需登录）
│   ├── (admin)/            # 管理后台（需 admin 角色）
│   └── api/                # API 路由
├── components/             # 组件
│   ├── ui/                 # shadcn/ui 基础组件
│   ├── landing/            # 落地页组件（配置驱动）
│   ├── auth/               # 认证相关组件
│   ├── ai/                 # AI 功能组件
│   └── shared/             # 共享组件
├── config/
│   └── site.config.ts      # 全局配置（修改此文件定制产品）
├── db/
│   └── schema/             # Drizzle ORM Schema
├── lib/
│   ├── auth/               # Better Auth 配置
│   ├── ai/                 # AI 工具（providers, credits）
│   └── payment/            # 支付抽象层
└── i18n/                   # 国际化
```

## 定制化

修改 `src/config/site.config.ts` 即可定制：

- 产品名称、描述、URL
- 落地页内容（hero、features、testimonials、FAQ）
- 定价方案
- 积分包
- AI 模型配置
- 认证提供商开关
- 社交链接

## 部署到 Vercel

1. Fork 此仓库
2. 在 [Vercel](https://vercel.com) 中导入项目
3. 配置环境变量
4. 部署

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/your-username/solosass-template)

## 微信扫码登录配置

1. 申请[微信公众平台](https://mp.weixin.qq.com/)账号或[微信开放平台](https://open.weixin.qq.com/)应用
2. 配置网页授权域名
3. 填写 `WECHAT_APP_ID` 和 `WECHAT_APP_SECRET`

## LinuxDo OAuth 配置

1. 前往 [connect.linux.do](https://connect.linux.do) 创建应用
2. 回调 URL 设置为 `{YOUR_URL}/api/auth/callback/linuxdo`
3. 填写 `LINUXDO_CLIENT_ID` 和 `LINUXDO_CLIENT_SECRET`

## Stripe 配置

1. 在 [Stripe Dashboard](https://dashboard.stripe.com/) 创建订阅价格和一次性价格
2. 配置 Webhook：`{YOUR_URL}/api/webhooks/stripe`，监听事件：
   - `checkout.session.completed`
   - `customer.subscription.created/updated/deleted`
   - `invoice.payment_succeeded`
3. 本地测试使用 `stripe listen --forward-to localhost:3000/api/webhooks/stripe`

## License

MIT

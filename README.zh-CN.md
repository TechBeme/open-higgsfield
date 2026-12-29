<div align="center">
  <img src="public/icon.svg" alt="Open-Higgsfield 标志" width="112" />

  # Open-Higgsfield

  **开源的、支持多个提供商的 Higgsfield 替代方案，用于 AI 图像和视频生成。**

  在一个专注的创作工作室中，使用 Magnific、Google AI Studio、Google Vertex AI、Vercel AI Gateway、ToAPIs、Runware 和 Pixel Router 的模型生成内容。

  <p>
    <a href="https://openhiggs.techbe.me"><strong>界面预览</strong></a>
    |
    <a href="#为什么选择-open-higgsfield">功能</a>
    |
    <a href="#支持的提供商">提供商</a>
    |
    <a href="#快速开始">快速开始</a>
    |
    <a href="CONTRIBUTING.md">贡献</a>
  </p>

  <p>
    <a href="https://github.com/TechBeme/open-higgsfield/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/TechBeme/open-higgsfield/actions/workflows/ci.yml/badge.svg" /></a>
    <a href="LICENSE"><img alt="MIT 许可证" src="https://img.shields.io/badge/license-MIT-d5ff47" /></a>
    <a href="https://nextjs.org"><img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-black?logo=next.js" /></a>
    <a href="https://www.typescriptlang.org"><img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white" /></a>
    <a href="https://github.com/TechBeme/open-higgsfield/stargazers"><img alt="GitHub 星标" src="https://img.shields.io/github/stars/TechBeme/open-higgsfield?style=social" /></a>
  </p>

  **语言：** [🇺🇸 English](README.md) · [🇧🇷 Português](README.pt-BR.md) · [🇪🇸 Español](README.es.md) · 🇨🇳 简体中文

  <p>
    <a href="https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FTechBeme%2Fopen-higgsfield"><img alt="使用 Vercel 部署" src="https://vercel.com/button" /></a>
  </p>
</div>

托管站点是界面预览，生成功能可能处于禁用状态。要生成图像和视频，请自行部署安装并连接你的提供商账户。

![Open-Higgsfield Studio 英文界面](docs/images/open-higgsfield-studio-en.png)

## 为什么选择 Open-Higgsfield？

AI 媒体模型分散在各个提供商、控制面板、请求格式和互不兼容的控件之间。Open-Higgsfield 将它们汇聚到一个快速的可视化工作区中：

- **在同一个工作室中生成图像和视频**，无需切换产品。
- **在 Magnific、Google AI Studio、Vertex AI、Vercel AI Gateway、ToAPIs、Runware 和 Pixel Router 之间选择图像和视频模型。**
- **为每个模型使用合适的控件**，包括由能力驱动的宽高比、分辨率、时长、种子、CFG、安全性和音频选项。
- **自然地使用参考素材**：支持图生图、图生视频、首帧/尾帧、视频和音频输入。
- **无需重新学习界面即可切换提供商**，因为任务、进度、错误和输出采用统一的工作流。
- **自带 API 密钥，掌控整个技术栈**：基于 MIT 许可、可自托管的 Next.js 应用。

## 截图

### 提供商管理

在一个地方连接你的账户、启用要使用的模型，并管理多个 API 密钥。只有已连接提供商提供的模型会出现在 Studio 中。

![Open-Higgsfield 提供商管理英文界面](docs/images/open-higgsfield-providers-en.png)

### 连接与模型选择

每个提供商都有各自的连接、优先级和模型可见性设置。在 Studio 中，可以按模型名称或 ID 搜索，并按提供商筛选。

| 提供商设置 | 可搜索的模型选择器 |
| --- | --- |
| ![Google AI Studio 连接与模型可见性](docs/images/open-higgsfield-provider-detail-en.png) | ![Studio 可搜索模型选择器英文界面](docs/images/open-higgsfield-models-en.png) |

### 图库与选择

搜索和筛选你的创作，调整缩略图大小，放大预览，复用提示词，或把图像送回编辑器。拖动图像可以调整顺序，在触摸屏上可以使用图块菜单。

选中一项后，点击任意其他图像的任意位置即可选中或取消选中。在空白图库区域拖动可绘制选择框；当已有选中项时，也可以从图像上开始该手势。绘制时按住 Shift/Ctrl/Cmd 可保留现有选择，按 Escape 可清除选择。可以一起下载或删除选中的项目。

![图库中选中多张图像的英文界面](docs/images/open-higgsfield-gallery-selection-en.png)

### 桌面端与移动端 Studio

紧凑的编辑器将图像/视频模式、模型选择、参考附件和模型专属设置集中在一起。在移动端，模式选择器位于编辑器上方。生成在后台运行，因此你可以在之前的任务完成时开始另一项创作。如果没有已连接的提供商和已启用的模型，生成功能将保持禁用。

<p align="center">
  <img src="docs/images/open-higgsfield-studio-mobile-en.png" alt="移动端 Open-Higgsfield Studio 英文界面" width="320" />
</p>

截图由 Playwright 从隔离工作区中的生产构建捕获。连接、提示词和海岸插画均为演示数据，并非真实的提供商输出。未使用任何真实 API 密钥、私有媒体或付费生成。

## 支持的提供商

在 **Providers** 页面连接提供商，或配置其环境凭据。内置目录当前包含以下图像和视频条目：

| 提供商 | 图像 | 视频 | 环境凭据 |
| --- | ---: | ---: | --- |
| Magnific | 50 | 117 | `MAGNIFIC_API_KEY` |
| Google AI Studio | 5 | 1 | `GEMINI_API_KEY` |
| Google Vertex AI | 4 | 4 | Google Cloud 凭据 |
| Vercel AI Gateway | 45 | 39 | `AI_GATEWAY_API_KEY` |
| ToAPIs | 51 | 51 | `TOAPIS_API_KEY` |
| Runware | 191 | 110 | `RUNWARE_API_KEY` |
| Pixel Router | 13 + Auto | 11 + Auto | `PIXELROUTER_API_KEY` |

数量于 2026 年 12 月 19 日通过 `/api/catalog` 核对。条目包含工作流变体，而不只是不同的上游模型。只有已连接提供商中已启用的模型会出现在 Studio 中。

目录包含 Gemini Image、Veo、Flux、Recraft、GPT Image、Kling、Wan、Runway、Seedance、Seedream、PixVerse、LTX、MiniMax、Z-Image 和 OmniHuman。模型可用性、定价、配额和预览访问由各上游提供商控制。

Runware 包含官方索引中所有 301 个具有可调用 AIR 的在线图像/视频模型（191 个图像、110 个视频），并带有模式校验和异步任务跟踪。全部默认启用；每个安装可以自行选择显示哪些模型。覆盖范围和限制见 [Runware 集成](docs/runware-models.md)。

Pixel Router 支持指定名称的模型或 Auto。每次请求在生成前都会根据单次输出上限检查价格。

凭据、提供商行为和扩展说明见 [提供商与模型](docs/providers.md)。

## 功能

- 文生图和文生视频生成
- 图生图和图生视频工作流
- 首帧、尾帧、角色、运动、视频和音频参考
- 感知模型的宽高比、尺寸、分辨率、时长、种子、CFG、风格和安全性控件
- 在支持的情况下提供原生音频和多镜头选项
- 拖放、粘贴、上传和公开 URL 输入
- 标准化的同步和异步生成任务
- 后台生成，带实时进度和独立的任务错误
- 可缩放预览、可复用提示词、图像参考和下载
- 可搜索图库，支持调整缩略图大小、持久排序、整卡选择、框选和批量操作
- 响应式桌面端和移动端命令界面
- 支持英语、巴西葡萄牙语和西班牙语界面，并带有持久语言选择器
- 每个提供商可配置多个加密连接、连接优先级、模型可见性控件，并在支持时进行模型发现
- 仅服务端的提供商凭据
- 支持本地 Node.js、Docker 和 Vercel 部署

## 技术栈

[![Next.js](https://img.shields.io/badge/Next.js_16-000000?logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React_19-20232a?logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_4-06b6d4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Vercel](https://img.shields.io/badge/Vercel-Deploy-000000?logo=vercel)](https://vercel.com/)

- Next.js App Router 和服务端路由处理程序
- React 19、严格模式 TypeScript、Tailwind CSS 4 和 Framer Motion
- 遵循 shadcn 规范的共享 UI 组件，构建于 Base UI 原语之上
- 使用 SWR 处理客户端数据，并使用 next-intl 支持英语、巴西葡萄牙语和西班牙语
- 由能力驱动的模型目录和提供商无关的生成契约
- Magnific API、Google Gen AI SDK、Vertex AI、Vercel AI Gateway、ToAPIs、Runware 和 Pixel Router
- 私有的 Vercel Blob/S3 媒体和带签名的参考 URL；支持旧版 Cloudinary
- PostgreSQL/Neon 任务历史，或显式的单进程本地存储

## 架构

```mermaid
flowchart LR
    U[Creative workspace] --> C[Model capabilities]
    C --> A[Generation API]
    A --> S[Provider-neutral service]
    S --> R[Provider registry]
    R --> F[Magnific]
    R --> G[Google AI Studio]
    R --> V[Vertex AI]
    R --> W[Vercel AI Gateway]
    R --> O[ToAPIs]
    R --> X[Runware]
    R --> P[Pixel Router]
    F --> T[Normalized tasks and assets]
    G --> T
    V --> T
    W --> T
    O --> T
    X --> T
    P --> T
    T --> U
```

界面读取模型能力，而不是特定提供商的规则。后端将每个请求转换为规范化的生成参数，解析对应的提供商适配器，并将同步结果或异步操作统一为相同的任务格式。

完整的请求生命周期和扩展点见 [架构](docs/architecture.md)。

## 快速开始

### 前置要求

- Node.js 22.23.4 或更高版本（位于 Node 22 系列内）
- npm 10+
- 至少一个受支持提供商的凭据
- 对于分布式部署：用于持久化媒体和参考上传的 Vercel Blob 或 S3 凭据；旧版 Cloudinary 为可选项

### 1. 克隆并安装

```bash
git clone https://github.com/TechBeme/open-higgsfield.git
cd open-higgsfield
npm ci
```

### 2. 配置连接加密

```bash
cp .env.example .env.local
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

将生成的值复制到 `.env.local`：

```dotenv
PROVIDER_CONFIG_ENCRYPTION_KEY=<paste-the-generated-value>
```

此密钥用于加密通过界面保存的提供商凭据。请在重启之间保持该值稳定，并将其与存储的配置分开备份；更换该值会导致现有连接无法解密。不要提交 `.env.local`。

### 3. 启动并连接提供商

```bash
npm run dev
```

打开 [http://localhost:3000](http://localhost:3000)。使用顶部栏的语言选择器在英语、葡萄牙语和西班牙语之间切换。

1. 打开 **Providers**，选择一个提供商，然后点击 **Add connection**。
2. 输入名称和 API 密钥，或 Vertex AI 的服务账户详情。你可以添加多个连接并设置它们的优先级。
3. 选择要显示的图像和视频模型，然后返回 **Studio** 并输入提示词。如果没有已启用的连接和模型，生成功能将保持禁用。

**Discover models** 可用于 Google AI Studio、Vercel AI Gateway 和 Runware。模型发现会保存候选项以供审核，不会自动启用新模型。自定义模型复用兼容的适配器，并需要经过审核的能力契约。参见[运行时配置](docs/providers.md#runtime-provider-configuration)。

开发环境绑定到 `127.0.0.1`。无凭据的开发必须保持本地运行；在暴露到其他环境之前，请使用显式凭据和 HTTPS 源。

### 环境变量凭据（可选）

对于通过环境变量管理的部署，只需在 `.env.local` 中配置你要使用的提供商：

```dotenv
# Magnific
MAGNIFIC_API_KEY=

# Google AI Studio
GEMINI_API_KEY=

# Google Vertex AI
GOOGLE_CLOUD_PROJECT=
GOOGLE_CLOUD_LOCATION=global
GOOGLE_SERVICE_ACCOUNT_JSON=

# Vercel AI Gateway
AI_GATEWAY_API_KEY=

# ToAPIs
TOAPIS_API_KEY=

# Runware
RUNWARE_API_KEY=

# Pixel Router
PIXELROUTER_API_KEY=

# Optional durable media and reference uploads (private Blob store)
# ASSET_STORAGE_MODE=vercel-blob
# ASSET_DELIVERY_MODE=private
# BLOB_READ_WRITE_TOKEN=
```

切勿将 `NEXT_PUBLIC_` 用于提供商凭据。Open-Higgsfield 仅从服务端模块读取这些凭据。

已保存的连接优先于环境变量凭据。如果你禁用了某个提供商的所有已保存连接，即使存在环境密钥，其模型也会从 Studio 中消失。

### Docker

复用上面配置好的 `.env.local` 文件，并在启动容器前完成生产环境设置。

```bash
docker compose up --build
```

在启动 Docker 之前，请根据[运维指南](docs/production.md)配置生产访问和单进程配置。它会将文件和历史记录存储在 `open-higgsfield-data` 卷中，并将 3000 端口发布到回环地址以供 HTTPS 反向代理使用。

## 在 Vercel 上部署

功能完整的生产部署不使用内置登录，并且需要 HTTPS 源、已迁移的 PostgreSQL 任务存储、持久的 Vercel Blob 或 S3 媒体存储，以及用于后台提交、观察和媒体存储的 **Vercel Workflows**。如需无需登录的公开界面演示，请使用 `APP_DEMO_MODE=true` 和 `GENERATION_ENABLED=false`；参见[公开演示配置](docs/production.md#public-demo)。不需要按分钟运行的 Cron 或 GitHub 调度器。配置和用量成本见[后台执行](docs/background-execution.md)。在显式配置 `GENERATION_ENABLED=true` 之前，新生成将保持禁用。

每个部署都是单个操作者自有的 BYOK 工作区。不存在按用户划分的所有权边界、应用内的金额预算或全局速率限制；如果操作者共享了 URL，所有访问者都会使用该部署的凭据和配额。在启用工作前，请配置提供商配额/预算和入口控制。Blob/S3 原始文件默认私有，显示和提供商引用使用会过期的链接。见[存储指南](docs/storage.md)。

部署前请按照[生产运维指南](docs/production.md)完成配置、迁移、Workflow 验证和回滚。

更新现有部署？关于 Git 集成、环境设置、迁移和验证，请参见 [Vercel 更新检查清单](docs/deployment.md#updating-an-existing-vercel-deployment)。本次更新需要迁移 `0003_workflow_queue.sql` 和 Workflow 执行配置；部署前请先按照检查清单操作。

## 命令

| 命令 | 用途 |
| --- | --- |
| `npm run dev` | 启动开发服务器 |
| `npm run lint` | 运行 ESLint |
| `npm run typecheck` | 运行 TypeScript 检查 |
| `npm test` | 运行单元测试和集成回归测试 |
| `npm run test:e2e` | 运行隔离的浏览器和无障碍测试 |
| `npm run build` | 创建生产构建 |
| `npm run check` | 运行依赖审计、lint、类型检查、测试、构建和浏览器测试 |
| `npm start` | 提供生产构建服务 |

浏览器测试的设置与隔离详情：[验证](docs/architecture.md#verification)。

## 文档

- [提供商与模型](docs/providers.md)：凭据、支持的集成以及如何添加提供商
- [架构](docs/architecture.md)：能力系统、提供商注册表、任务与存储
- [部署](docs/deployment.md)：Vercel、Docker、Node.js、安全与持久化
- [贡献指南](CONTRIBUTING.md)：开发流程和拉取请求
- [安全政策](SECURITY.md)：负责任的漏洞报告

## 贡献

欢迎贡献，包括新的提供商和模型系列、无障碍、翻译、测试和创作工具。

1. 阅读 [CONTRIBUTING.md](CONTRIBUTING.md)。
2. Fork 仓库并创建一个聚焦的分支。
3. 运行 `npm run check`。
4. 使用提供的模板打开拉取请求。

如果 Open-Higgsfield 对你有帮助，请 **给仓库点星**，将它分享给其他创作者，并向我们展示你的作品。

## 安全

请勿在公开 issue 中报告漏洞。请遵循 [SECURITY.md](SECURITY.md)，并勿在报告中包含提供商凭据、私有生成媒体或个人数据。

## 免责声明

Open-Higgsfield 是一个独立的开源项目。它与 Higgsfield AI、Magnific、Google、Vercel 或任何模型提供商均无关联，也未获得其认可或赞助。产品和模型名称归各自所有者所有。可用性、定价、配额、API 和能力可能会在上游发生变化。

你需对提供商费用、生成内容、部署安全以及遵守提供商条款和适用法律负责。

## 许可证

基于 [MIT 许可证](LICENSE) 发布。

---

<div align="center">

**由 [Rafael Vieira](https://github.com/TechBeme) 开发**

[![GitHub](https://img.shields.io/badge/GitHub-TechBeme-181717?logo=github)](https://github.com/TechBeme)
[![Fiverr](https://img.shields.io/badge/Fiverr-Tech__Be-1DBF73?logo=fiverr)](https://www.fiverr.com/tech_be)
[![Upwork](https://img.shields.io/badge/Upwork-Profile-14a800?logo=upwork)](https://www.upwork.com/freelancers/~01f0abcf70bbd95376)
[![Email](https://img.shields.io/badge/Email-contact@techbe.me-EA4335?logo=gmail)](mailto:contact@techbe.me)

</div>

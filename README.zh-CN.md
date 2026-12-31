# AI Factory · 搭建自己的 AI Factory

> Language: [English](README.md) | **中文**

**搭建自己的 AI Factory。** 这个项目的核心启发：不一定要找到一个已经实现所有功能的项目——可以把它组合起来，构建一个统一的生产平台，由 Agent 自动操作。

这些项目让我们看到：现在能生产游戏素材，将来同一套架构也能生产漫画、短剧、广告、宣传图片、视频，甚至音乐和音效。而且每条生产线都可以独立增加新的模型和工作流，不必重新开发整个系统。本仓库是一次真正的 AI Factory 项目实验：研究各项目优点，找到一个可组合、可扩展、能够由 Agent 自动操作的生产架构。这对以后做 Oasis、AI 游戏素材以及全球化短剧产品都会很有价值。

## 目标功能结构图

![AI Factory 目标功能结构图](docs/architecture.svg)

```mermaid
flowchart TD
    M["AI Factory Manager<br/>Codex / Claude Code / 本地 Agent<br/>理解任务 · 拆解任务 · 分配生产线 · 检查结果"]
    S["Prompt Engine（隐藏的内部服务）<br/>为漫画 / 游戏 / 视频提供统一 LLM 服务"]
    G["Game Factory<br/>SpriteKiln"]
    V["Video Factory<br/>FlixML / Spool"]
    C["Comic Factory<br/>S1：一页的想法 → 约 240 字故事"]
    W["ComfyUI + MCP + Workflow Engine<br/>统一模型调用 · 工作流执行 · 队列 · 任务状态 · 错误重试"]
    A["Unified Asset Library<br/>统一素材管理 · 版本控制 · 质量审核 · 元数据 · 导出"]

    M --> S --> G & V & C --> W --> A
```

## 平台由哪些部分组成

- 🧠 **AI Factory Manager** —— Codex / Claude Code / 本地 Agent：理解任务、拆解任务、分配生产线、检查结果。当前优先开发这个模块。
- ✍️ **Prompt Engine（隐藏的内部服务）** —— 首页已隐藏 Prompt Studio 卡片。Engine 为 Comic Factory S1（单页中文故事）以及未来的游戏/视频产线提供统一的 LLM 调用能力，本地 Ollama 与云端 OpenCode Go（Hy4 flash）共用同一套 Provider 契约。
- 🎮 **Game Factory** —— SpriteKiln：游戏角色 sprite、图块、UI 与动画帧。
- 🎬 **Video Factory** —— FlixML / Spool：短剧、广告与宣传视频。
- ✨ **创作故事（Story Studio）** —— 首页第四个标签：粘贴网页链接 → 服务端代理抓取并提取网页图片与正文 → 本地 Ollama / 云端 OpenCode 提炼摘要与旁白 → 每张图片作为参考图走 ComfyUI 图生图工作流生成不同风格图 → 用图生视频工作流创作视频（封面主题从内置 160+ 个自然风景、天气天象、城市社会、花草动物等真实场景中心词中随机抽取，可换主题或微调提示词；一次生成手机 720×1280 与电脑 1920×1080 两种尺寸，按屏幕宽度自动切换，手机全屏、桌面居中且不留上下边距）→ 用 TTS 工作流（预设音色 / 描述造声 / 创作音色里的本地音色）把文字转成音频 → 合并音视频并下载成品；图文版的 03 卡支持按六种语种选音色、自动翻译旁白、生成多个语种版本并在故事书/刷书页/导出 HTML 中切换播放，配音统一输出 Ogg Opus 48 kbps 以减小体积并保持清晰人声。网页与图片代理在本地由 Vite 中间件提供（`/api/story/page`、`/api/story/image`），线上由 Cloudflare Worker / Pages Function（以及 Vercel Function）提供。
- 🎙️ **创作音色（Voice Studio）** —— 只负责创作和收藏各种音色，支持中文普通话、美式英语、英式英语、粤语、日文、韩语六种语种；已接入 Qwen3-TTS 1.7B（VoiceDesign / CustomVoice / Base）、VoxCPM2，共 5 个 ComfyUI 工作流（描述造声 / 参考克隆 / 预设音色）；按语种自动配好描述灵感、试听台词和语气提示（音色描述与试听台词均带「自定义」标签，可直接输入自己的内容并按语种自动保存草稿），并给每个音色自动起一个简短、好记、有语种个性的名字（可一键换名或自己修改），音色库可按语种筛选；试听点「通过」后，除保存到本地音色库外，还会把音频与音色信息同步上传到云端 Supabase（`cloud_voices` 表与 `studio-voices` 存储桶）。
- 🎧 **长音频工程引擎（Story Studio 内置）** —— 在「创作故事」生成有声故事书时始终启用：把选定音色固化为声音身份（同一参考音频 / 逐字稿 / seed，可先生成并确认约 15 秒「长文定妆音」作为全文固定参考），支持 100 / 140 / 180 字分段、按章约 1200 字长段一次生成与整篇一次生成；分段不产生孤立的短线，按句间 / 段间 / 章间边界插入设计好的停顿（自然 / 舒缓 / 紧凑三档），并给每段设定目标语速（字/秒）由母带逐段微调对齐。合成时每段先出 1 个候选，语速或可选本地 mlx-whisper 转写校验不达标时最多补 2 个候选择优；仅 VoxCPM2 使用本地 Ollama 生成的一篇总基调 + 少量章节转折提示（Qwen3 Base 克隆不接受 `instruct`）。ffmpeg 母带逐段裁剪首尾静音、对齐响度、统一到 -16 LUFS / 真峰值 ≤ -1.5 dBTP，输出 Ogg Opus 48 kbps。服务端为 `services/audio-studio/` + `vite/audioStudioProxy.ts`（`/api/audio-studio`），产物持久化在 `data/audio-studio/jobs/`。
- 📚 **Comic Factory** —— 我们**完全自研**的流水线，不拿第三方 GPL 代码。一次流水线只做一页漫画：标题与这一页的想法 → 约 240 字的一页故事（S1，原「故事大纲+正文」两卡已合并）→ 本页分格 → 分镜提示词 → ComfyUI 整页出图 → 导出 PDF / CBZ / PNG。S4 只读取你在 ComfyUI 中保存好的文生图工作流（点「刷新连接」即可加载），把版式与每格已通过的提示词拼成一个整页提示词，直接提交，不做改写、不注入 LoRA。暂不支持对白生成（无气泡台词阶段）。**导出已并入 S4 卡片，不再有单独的 S5 卡片**，直接在浏览器导出 PDF / CBZ / PNG。
- ⚙️ **ComfyUI + MCP + Workflow Engine** —— 统一模型调用与工作流执行，共享队列、任务状态与错误重试；新模型/工作流按生产线插拔。
- 🗂️ **Unified Asset Library** —— 统一素材管理、版本控制、质量审核、元数据、导出。

## 设计原则

1. **组合而非重写** —— 每条生产线都是插件；平台提供队列、状态、重试与素材层。
2. **Agent 可操作** —— 任务、步骤、运行与结果都是结构化数据，Agent 可读写与核验。
3. **按生产线扩展** —— 某条产线新增模型或工作流，不影响其它产线。
4. **密钥只在服务端** —— 模型密钥放在 Edge Function / Vault，绝不进 `VITE_` 变量。

## 快速开始

```bash
npm install
npm run dev
npm run build   # tsc + vite build
npm run lint    # ESLint
npm run deploy:cf     # 构建并部署到 Cloudflare Workers
npm run deploy:pages  # 构建并部署到 Cloudflare Pages
```

Cloudflare Workers 部署使用 Workers 静态资源（`wrangler.jsonc`，SPA 路由回退到 `index.html`）；`workers/opencode-proxy.js` 把同源 `/api/opencode/*` 转发到持有 `OPENCODE_API_KEY` 的 Supabase Edge Function `opencode-llm`。Cloudflare Pages 部署由 `functions/api/opencode/[[path]].js`（Pages Functions）做同样的转发，并由 Pages 自动处理 SPA 回退；项目名为 `ai-factory-lunarx`（`https://ai-factory-lunarx.pages.dev`）。Vite 在构建时从 `.env.local`（或 CI 环境变量）内联 `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY`；`OPENCODE_API_KEY` 只留在服务端。

打开开发地址即可看到首页功能图。点击 **AI Factory Manager** 体验任务原型；点击 **Comic Factory** 进入我们自研的漫画工作台。卡片按进度出现：一开始只有「漫画项目」；创建项目后出现「漫画项目与故事」；点「创建第一页」后才出现「本页故事」（S1）；之后随审核进度依次出现分页分格（S2）、分镜提示词（S3）与整页出图加导出（S4）。「模型调用」改为弹窗，每张后续卡片都有模型选择按钮，默认 qwen4:35b。本地生成需保持 `ollama serve` 运行，开发服务器把 `/ollama` 代理到 `127.0.0.1:11434`，自动识别 `qwen4:35b`、`qwen3:8b`、`qwen3:14b`、`qwen3.8:latest` 等模型。部署到 Vercel 后浏览器连不到本机 ComfyUI：05 卡切到**连接器**模式，在本机运行 `npm run connector`（先在 SQL Editor 执行 `supabase/schema.sql`），连接器领取队列任务、用本地 ComfyUI 出图并上传结果；队列管理页在本地开发的 `http://localhost:5173/admin`。云端生成切到 **OpenCode Go（Hy4 flash）**：Go API Key 只存服务端（本地开发填 `.env.local` 的 `OPENCODE_API_KEY` 走 Vite 代理；生产用 `supabase secrets set OPENCODE_API_KEY=…` 存进 Vault，由 `opencode-llm` Edge Function 转发，绝不进 `VITE_` 变量）。本地 Ollama 不可用时（如部署到 Vercel 后没有 localhost 模型服务），模型选择会自动切到云端并显示 `hy4-flash`。

Comic Factory S1：新建项目填「漫画名字」和「漫画故事」（两个输入框样式一致）；项目列表显示标题和一行故事大纲，点项目打开「漫画项目与故事」卡片并点「创建第一页」，才出现「本页故事」卡片。在这里用一个多行输入框写下这一页的想法，点「创建本页故事」一次生成约 240 字的一页故事（3～4 格容量，起承转合完整）。可编辑、复制、重写并通过审核；一个项目只有一段故事，不写成长篇。只有通过的正文才计入小说全文。删除需原地确认，不会误删。

Comic Factory S2：以 S1 已通过的正文为输入，让模型输出严格 JSON 的分格结果（固定 1 页，版式 single / stack2 / stack3 / grid4，每格含正文片段、画面提示与画面比例；不生成对白）。可切换版式、编辑文案并通过审核；重新分格会产生新版本。只有通过的页面才进入 S3 的输入。

Comic Factory S3：以 S2 已通过的页面为输入，把每格的画面提示、正文片段交给隐藏的 Prompt Engine 扩展成结构化图像 Prompt，再由 Composer 拼成英文提示词。画面风格下拉只显示 5 种 Comic Factory 漫画风格，每种对应一个本机 ComfyUI 工作流和 LoRA 触发词；提示词只描述分格场景，开头加触发词，风格描述和负面词都由工作流自带。逐格编辑、复制、通过审核或单独重新生成；修改 S2 分格会让对应提示词退回待审核。只有通过的提示词才进入 S4 整页出图。

Comic Factory S4：把 S2 版式与每格已通过的提示词拼成一个整页提示词（触发词只出现一次、逐格场景按阅读顺序、明确格数与排列），通过该风格对应的 ComfyUI 工作流一次生成一张正方形整页漫画；审核通过后在同一张卡片里导出 PDF / CBZ / PNG。05 卡内部为一块平铺内容（无编号分区、无展开/折叠）：ComfyUI 连接状态与工作流选择只在本地模式出现，选云端时隐藏，导出并入出图同一区块。旧页面（本次改动前的逐格图片）仍会回退到 Canvas 合成导出。

页面提供想法/故事一键复制、按历史调用（首次用模型经验值）估算耗时的进度条，以及「查看调用日志」按钮（记录时间、模型、耗时、token）。想法输入框按用户要求去掉了清空 × 按钮。模型的思考块（`<thought>`/`<thinking>` 标签、`reasoning_content` 字段）会在本地剥除。

## 目录结构

```
apps/web/                       # Vite + React 前端
  src/
    lib/        # 数据层与 Hooks
    components/ # 可复用 UI，包括 Comic Factory 面板
    pages/      # 首页 / Manager / Comic Factory / 敬请期待
    styles/     # 分段 CSS
services/prompt-engine/         # 隐藏的共享提示词引擎
  providers/ollama.ts           # 本地 Ollama（图像 Prompt + Chat）
  prompts/ schemas/ composer/   # 图像提示词资产
services/comic-factory/         # 我们自研的 S1→S4 漫画流水线
  providers/openai-compatible.ts # OpenCode Go Hy4 flash / 任意 OpenAI 兼容端点
  providers/llm-as-prompt-provider.ts # LLMProvider → PromptProvider 桥接
  prompts/s1.md, s2.md, outline.md # 自写、版本化的提示词模板
  stages/s1.ts                  # 一页中文故事扩写（约 240 字）
  stages/s2.ts                  # JSON 分页分格 + 结构校验
  stages/s3.ts                  # 复用 Prompt Engine 生成每格提示词
  scripts/eval-s1.mjs           # 8B / 14B / 27B 同题对比
packages/shared/
  prompt-types/                 # 图像 Prompt 契约
  llm/                          # 共享 LLMProvider 契约
docs/architecture.svg           # 上面的功能结构图
supabase/schema.sql             # 参考设计：任务 / 步骤 / 运行 / 素材
AGENTS.md                       # Agent 在本仓库的工作规则
ARCHITECTURE.md                 # 设计说明与规划架构
```

> Prompt Studio 已从首页隐藏；Prompt Engine 变成后台通用服务，服务漫画与未来的游戏/视频产线。

## 路线图

- [x] 首页功能板块图，卡片可点击进入二级页面
- [x] AI Factory Manager 原型（拆解 → 分配 → 执行 → 检查）
- [x] Prompt Engine 转为隐藏的共享服务（首页移除 Prompt Studio 卡片）
- [x] Comic Factory S1：标题/想法 → 约 240 字的一页故事与审核门（原两卡已合并）
- [x] Comic Factory S2：分页分格（JSON 输出 + 版式预览 + 审核门）
- [x] Comic Factory S3：每格提示词（复用 Prompt Engine）
- [x] Comic Factory S4：ComfyUI 整页出图（读取本地已保存的 T2I 工作流）
- [x] Comic Factory S5：PDF / CBZ / PNG 导出并入 S4 卡片
- [ ] ComfyUI 对接：把最终 Prompt 提交给 MiniMax H3 Image 工作流
- [ ] Workflow Engine：统一队列、运行状态、重试、ComfyUI/MCP 适配器
- [ ] Unified Asset Library：版本、质量审核、元数据、导出
- [ ] 真实生产线接入：SpriteKiln / FlixML·Spool / Comic Pipeline
- [ ] Agent 自动化：Codex / Claude Code / 本地 Agent 驱动 Manager

---

[English](README.md) · **中文**

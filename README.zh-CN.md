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
    C["Comic Factory<br/>S1：中文大纲 → 正文"]
    W["ComfyUI + MCP + Workflow Engine<br/>统一模型调用 · 工作流执行 · 队列 · 任务状态 · 错误重试"]
    A["Unified Asset Library<br/>统一素材管理 · 版本控制 · 质量审核 · 元数据 · 导出"]

    M --> S --> G & V & C --> W --> A
```

## 平台由哪些部分组成

- 🧠 **AI Factory Manager** —— Codex / Claude Code / 本地 Agent：理解任务、拆解任务、分配生产线、检查结果。当前优先开发这个模块。
- ✍️ **Prompt Engine（隐藏的内部服务）** —— 首页已隐藏 Prompt Studio 卡片。Engine 为 Comic Factory S1（大纲润色、中文正文）以及未来的游戏/视频产线提供统一的 LLM 调用能力，本地 Ollama 与云端 Gemma 4 共用同一套 Provider 契约。
- 🎮 **Game Factory** —— SpriteKiln：游戏角色 sprite、图块、UI 与动画帧。
- 🎬 **Video Factory** —— FlixML / Spool：短剧、广告与宣传视频。
- 📚 **Comic Factory** —— 我们**完全自研**的流水线，不拿第三方 GPL 代码。S1–S5 已完成：中文大纲 → 正文 → 分页分格 → 分镜提示词 → ComfyUI 逐格出图 → 分页合成与整册导出。S4 提供 Qwen-Image-2.1 路线：先用 PE-T2I 风格改写提示词、再注入 Font(0.35) 与 Manga(0.4) LoRA，让气泡台词在生图阶段一次画好；原有 SDXL/FLUX 工作流照常可选。**S5 把分页合成与整册导出合并到同一张卡片**，直接在浏览器导出 PDF / CBZ；因为文字已由模型画进气泡，不再需要独立的叠字/编辑阶段。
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
```

打开开发地址即可看到首页功能图。点击 **AI Factory Manager** 体验任务原型；点击 **Comic Factory** 进入我们自研的漫画工作台，六个流水线卡片从左到右依次是漫画项目、模型调用、故事大纲、正文（S1）、分页分格（S2）与分镜提示词（S3）。本地生成需保持 `ollama serve` 运行，开发服务器把 `/ollama` 代理到 `127.0.0.1:11434`，自动识别 `qwen3:8b`、`qwen3:14b`、`qwen3.8:latest` 三个模型。云端生成切到 **Gemma 4** 并填 Gemini API Key（自托管原型存在本地，上线必须移到服务端）。

Comic Factory S1：新建中文大纲项目 → 润色大纲 → 生成正文 → 逐段通过/编辑/重生成。只有通过的段落才计入小说全文。删除段落需原地确认，不会误删。

Comic Factory S2：以 S1 已通过的正文为输入，让模型输出严格 JSON 的分页分格结果（版式 single / stack2 / stack3 / grid4，每格含旁白、对白、画面提示与画面比例）。页面以页面缩略图预览分格，可切换版式、编辑文案、逐页通过审核；重新分页会产生新版本。只有通过的页面才进入 S3 的输入。

Comic Factory S3：以 S2 已通过的页面为输入，把每格的画面提示、正文片段与对白交给隐藏的 Prompt Engine 扩展成结构化图像 Prompt，再由 Composer 拼成英文提示词。画面风格下拉合并去重为 20 种中文预设，分「漫画流派 / 绘画与影像 / 数字与幻想」三组；每种风格都有自己的英文标签、针对性画面规则和互斥风格词，切换风格会真正改变发给 LLM 的提示词，而不只是改个名字。逐格编辑、复制、通过审核或单独重新生成；修改 S2 分格会让对应提示词退回待审核。只有通过的提示词才进入 S4 逐格出图。

页面提供大纲/段落一键复制、按历史调用（首次用模型经验值）估算耗时的进度条，以及「查看调用日志」按钮（记录时间、模型、耗时、token）。大纲输入框按用户要求去掉了清空 × 按钮。Gemma 4 的 `<thought>` 思考块会在本地剥除；请求里不传 `reasoning_effort`（Gemini 会返回 400）。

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
services/comic-factory/         # 我们自研的 S1→S6 漫画流水线
  providers/openai-compatible.ts # Gemma 4 / 任意 OpenAI 兼容端点
  providers/llm-as-prompt-provider.ts # LLMProvider → PromptProvider 桥接
  prompts/s1.md, s2.md, outline.md # 自写、版本化的提示词模板
  stages/s1.ts                  # 大纲润色 + 中文正文扩写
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
- [x] Comic Factory S1：中文大纲润色 + 正文分段与审核门
- [x] Comic Factory S2：分页分格（JSON 输出 + 版式预览 + 审核门）
- [x] Comic Factory S3：每格提示词（复用 Prompt Engine）
- [x] Comic Factory S4：ComfyUI 逐格出图（含 Qwen-Image 路线）
- [x] Comic Factory S5：分页合成与 PDF / CBZ 整册导出（同一张卡）
- [ ] ComfyUI 对接：把最终 Prompt 提交给 MiniMax H3 Image 工作流
- [ ] Workflow Engine：统一队列、运行状态、重试、ComfyUI/MCP 适配器
- [ ] Unified Asset Library：版本、质量审核、元数据、导出
- [ ] 真实生产线接入：SpriteKiln / FlixML·Spool / Comic Pipeline
- [ ] Agent 自动化：Codex / Claude Code / 本地 Agent 驱动 Manager

---

[English](README.md) · **中文**

# AI Factory · Agent 工作规则

本文件对所有在此仓库工作的 agent 生效；与用户级全局规则同时遵循。

## 项目概览

目标：搭建自己的 AI Factory —— 把已有的优秀项目（SpriteKiln / FlixML·Spool / Comic Pipeline / ComfyUI·MCP 等）组合成一个**可组合、可扩展、可由 Agent 自动操作**的统一生产平台。技术栈：React 19 + Vite + TypeScript；后端设计参考 Supabase（Auth / Postgres / Realtime / Storage / Edge Functions）。当前阶段为原型开发，优先把首页功能板块与 AI Factory Manager 做扎实。

## 常用命令

- `npm run dev` — 本地开发
- `npm run build` — tsc 类型检查 + vite 构建（**提交前必须通过**）
- `npm run lint` — ESLint（**提交前必须通过**）
- **不要主动停止 / 杀掉用户已启动的 `npm run dev`（5173 端口）实例**：改代码直接交给 Vite HMR，需要浏览器验证时复用现有实例；禁止 `pkill vite`、`kill` 或另起 dev server，除非用户明确要求重启。

## Git 提交纪律

- **不要主动执行 `git commit` / `git push` 等提交类命令**，只有用户明确要求提交时才执行。
- **commit message 一律用英文**（标题与正文）。
- 不主动创建/删除远程分支、不主动改 remote；涉及远程仓库的操作先与用户确认。

## 代码文件规模

- **尽量每个代码文件不超过 200 行**（含 `.ts` / `.tsx` / `.css`）。新写代码优先拆分模块；修改已接近或超过 200 行的文件时，顺手做低风险拆分（提取子组件、工具函数、样式分段），不引入行为变化。

## 架构与分层

- `apps/web/src/lib/` — 与 React 无关的数据层与 Hooks（任务拆解、Comic S1 编排、存储、IME 防护等）；`components/` — UI；`pages/` — 页面；`styles/` — 分段样式。
- `services/prompt-engine/` — **隐藏的通用提示词引擎**（首页不显示 Prompt Studio 卡片）；`services/comic-factory/` — 我们自研的漫画流水线（S1→S5，一次流水线只做一页；S1 由原「故事大纲 + 正文」合并，S5 负责合成与导出本页），不复制第三方 GPL 代码，只借鉴机制。
- `packages/shared/llm/` — `LLMProvider` 共享契约；本地 Ollama、云端 OpenCode Go（Hy4 flash）都实现它。`packages/shared/prompt-types/` — 图像 Prompt 契约。
- `supabase/schema.sql` — 数据库结构的唯一真实来源；改表结构必须同步更新此文件。
- 数据库设计原则参考成熟做法：`if not exists` 幂等建表、RLS 限定 owner、Realtime 表用 `replica identity full`、服务端定时任务兜底、密钥只放服务端（Edge Function / Vault），绝不进 `VITE_` 变量。
- 产品形态先做**本地自托管优先**：本地 Ollama / ComfyUI 由开发代理或本地连接器访问；云端模型密钥上线后必须在服务端，前端 `VITE_` 变量里绝不出现 key。
- 新增生产线（game / video / comic / …）时通过注册表/配置扩展，不要改页面结构；工作流引擎提供统一队列、任务状态与错误重试。

## 输入框与输入法（IME）· 强制规则

- **所有文本输入框的 Enter 处理必须防输入法误触**：中文/日文/韩文等有候选词的输入法在组词状态下，按 Enter 是"确认候选词上屏"，绝不能触发业务逻辑（发送/保存/确认/跳转下一字段）。
- 统一使用 `src/lib/ime.ts` 的 `useImeEnter()`：
  ```tsx
  const ime = useImeEnter()
  <input {...ime.imeProps} onKeyDown={(e) => {
    if (ime.imeConsumesEnter(e)) return
    if (e.key !== 'Enter') return
    e.preventDefault()
    // ...业务逻辑...
  }} />
  ```
- 判定必须同时覆盖三种信号：`nativeEvent.isComposing`（标准）、`keyCode === 229`（旧内核组词中）、以及 Safari 时序（compositionend 先于提交 Enter 的 keydown，由 hook 内的 ref 延迟一拍兜住）——不能只查 `isComposing`。
- 新增任何带 Enter 行为的输入框（单行/多行）都必须接这个 hook；review 时把"输入框 Enter 没接 ime 防护"当作 bug。

## 输入框清空按钮（Clear button）· 设计原则

- 文本输入框（任务描述等）在**有内容时**，在输入框内部右侧显示一个 `×` 清空按钮，作为输入框的一部分（绝对定位覆盖在输入框内，不放在输入框外部）。
- 清空按钮点击后清空内容并重新聚焦输入框；点击时必须 `preventDefault`，避免抢走输入框焦点（移动端键盘不收起）。
- 实现时：外层 `position: relative` 容器包裹 `input` 与按钮；`input` 宽度 `100%`，并设置右侧 `padding-right` 为按钮留出空间；按钮 `position: absolute; right; top: 50%; transform: translateY(-50%)`。
- 新增任何带清空功能的输入框都应遵循此布局，review 时把"清空按钮在输入框外部/遮挡文字/点击失焦"当作 bug。
- 例外：Comic Factory 的「这一页讲什么」输入框按用户要求**不放清空图标**，保留复制按钮即可。

## 移动端列表交互 · 强制规则

- **移动端（触屏）下，手指在列表上滑动时，不得触发列表项的点击态/背景色变化**：`:hover` 在触屏上会粘滞，滑动时会出现"先被点击"的背景色。所有列表项（任务行、步骤行、设置菜单等）在 `@media (hover: none), (pointer: coarse)` 下必须将 `:hover` 背景设为透明，并为滚动容器添加 `touch-action: pan-y` 与 `-webkit-overflow-scrolling: touch`。
- review 时把"移动端滑动列表项出现背景色变化"当作 bug。
- `touch-action: pan-y` / `-webkit-overflow-scrolling: touch` 只加在**真正需要内部滚动**的容器上：Comic Factory 普通卡片内容区不加；放大卡片的 `.pipeline-card-fold` 需要加。

## Comic Factory 卡片内容区 · 强制规则

- **普通（未放大）卡片的内容区不出现纵向滚动条**：内容有多长就把卡片撑多高，不设 `max-height` / `overflow-y: auto`，由页面本身滚动。
- **放大到屏幕中央的卡片例外**：桌面端上下各留 50px 间距（首页嵌入流程 80px）；≤900px 时按真实 CSS 尺寸在可见视口（`visualViewport`）中竖向居中，高度上限只留出安全区（上下取 `max(20px, env(safe-area-inset-*))` 同一值），长卡片上下边距保持相等，内容只在卡片内部滚动；卡片标题固定在顶部，只有内容区 `.pipeline-card-fold` 内部滚动；桌面端左右切换箭头位于卡片 50% 高度处（即视口中央），滚动时不随之移动；≤900px 不显示箭头，改用手指在卡片上左右滑动切换卡片（`PipelineCard` 的触摸手势；上下滑动只滚动卡片内容、不切卡，卡片外空白处不响应）；放大期间锁 `body.overflow`，让滚轮作用于卡片内容。
- **放大态必须限制所有卡片的高度**：`.comic-pipeline.has-focused-card .pipeline-card` 统一加 `max-height: calc(100vh - 100px)`。否则切换时旧卡片因为 `leaving` 仍带 `is-focused`，要等动画结束才恢复原高度，会把新卡片的网格行顶下去，造成"居中后闪一下跳到屏幕底部"的 bug。
- **卡片内每个"格子"的展开/收起交互统一**：标题区整条可点击切换；箭头统一放在**最右侧**。统一使用 `src/components/ItemHead.tsx`，不要在各卡片里各写一套按钮/箭头。
- **顶部带操作按钮时**：按钮必须放在 `ItemHead` 的 `actions` 里，作为标题按钮的**兄弟节点**（绝不能把 `<button>` 嵌套进 `<button>`），因此按钮点击天然不会触发展开/收起，不需要靠 `stopPropagation` 兜底。
- 适用范围：正文 S1、分页分格 S2、分镜提示词 S3、逐格出图 S4 的每一个条目；新增同类条目一律照此实现，不允许再出现左侧箭头。例外：05 卡（整页出图与导出）按用户要求平铺展示，不设分区标题与展开/折叠，导出并入出图同一区块，云端时隐藏 ComfyUI 连接与工作流库。
- review 时把"卡片内容区有滚动条""箭头在左侧""只有小箭头能点、整条标题点不动""顶部按钮点击误触发展开/收起"都当作 bug。

## 结构速览

- `apps/web/src/lib/` — 数据层与纯逻辑（不依赖 React）；`components/` — UI；`pages/` — 路由页面；`styles/` — 分段 CSS。
- `services/prompt-engine/` — 提示词引擎：`providers/`（本地 Ollama，以后可加云端 LLM）、`prompts/`（提示词规则）、`schemas/`（JSON 输出结构）、`composer/`（最终英文 Prompt）。
- `packages/shared/prompt-types/` — Engine 与 UI 共享的类型契约；改数据结构时三处同步。
- Vite 把 `/ollama` 代理到 `http://127.0.0.1:11434`；模型密钥与服务端逻辑不进前端 `VITE_` 变量。
- `supabase/schema.sql` — 数据库结构（唯一真实来源）。
- `.env.local`（不入库）— 后续接入 Supabase / 模型服务时见 `.env.local.example`。

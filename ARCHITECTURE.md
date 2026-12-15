# AI Factory 架构说明

> 本文是**设计参考**，借鉴 one-hour 项目的分层方式、Supabase 幂等建表 / RLS / Realtime / 服务端兜底等实践，用于指导本仓库后续开发；不是已完成实现清单。

## 一、定位

把已有的单点项目（SpriteKiln、FlixML / Spool、Comic Pipeline、ComfyUI + MCP）组合成一个统一生产平台：

- 上层：**AI Factory Manager**，由 Codex / Claude Code / 本地 Agent 理解、拆解、分配、验收任务。
- 中层：各条**生产线**（game / video / comic / …），各自注册模型与工作流。
- 底层：**Workflow Engine**（统一模型调用、工作流执行、队列、任务状态、错误重试）与 **Unified Asset Library**（素材管理、版本、审核、元数据、导出）。

目标：新增一条产线或一个新模型时，只做注册/配置，不改平台主干。

## 二、分层（参考 one-hour 的 UI → facade → 远端/本地 → 数据库分层）

```text
┌──────────────────────────────────────────────┐
│ UI 层  apps/web/src/pages + components        │
│ 首页功能图 / Manager / Prompt Studio / 素材库  │
└──────────────┬───────────────────────────────┘
               │ typed API（任务 / 提示词 / 素材）
┌──────────────▼───────────────────────────────┐
│ 领域层                                        │
│ apps/web/src/lib：taskEngine · store · ime     │
│ services/prompt-engine：Provider → Schema →    │
│   Composer（本地 Ollama，可扩展云端 LLM）       │
│ packages/shared/prompt-types：共享契约          │
└──────────────┬───────────────────────────────┘
               │ Supabase / 本地 Ollama / IndexedDB
┌──────────────▼───────────────────────────────┐
│ 数据层 supabase/schema.sql                    │
│ factory_tasks / steps / workflow_runs / assets│
│ RLS + Realtime + 定时重试兜底                 │
└──────────────────────────────────────────────┘
```

## 三、Prompt Engine（隐藏的共享服务）

```text
中文创意 + 风格 → buildUserPrompt → Provider(Ollama) → JSON Schema 解析
              → Composer 拼装 → 英文 Prompt（供 S3 等产线使用）
```

- 首页已隐藏 Prompt Studio 卡片；Engine 不再是一个面向用户的独立页面，而是后台通用 LLM 服务。
- `providers/ollama.ts`：同时提供图像 Prompt 的 `generate()` 与通用文本的 `chat()`；`think: false` 避免 Qwen3 思考占满输出；Vite 把 `/ollama` 代理到本地 11434。
- `packages/shared/llm/` 的 `LLMProvider` 是新的统一契约；本地 Ollama 与云端 OpenCode Go（Hy4 flash）都实现 `chat/listModels`。`packages/shared/prompt-types/` 继续服务图像 Prompt 结构。
- 第 6 步（暂缓）：把 `englishPrompt` 作为输入提交给 ComfyUI 的 MiniMax H3 Image 工作流。

## 四、Comic Factory S1 / S2（已实现，自研）

```text
标题 + 这一页的想法（03/04 合并为一张「本页故事」卡）
              → S1 一次写完约 240 字的一页故事（review）
              → 通过 / 编辑 / 重写 → 本页正文
              → S2 生成本页分格（JSON，固定 1 页）→ 分格（review）→ 通过 → 供 S3 使用
```

- `services/comic-factory/prompts/*.md`：我们**自己编写**的版本化提示词模板，不复制第三方项目内容；`?raw` 导入后抽出系统提示词与用户模板。
- `stages/s1.ts`：Provider 无关；`expand()` 一次生成约 240 字的单页中文故事，系统提示词要求 3～4 个画面节拍、起承转合完整；目标字数写在 `prompts/s1.md`，`think: false`。
- 输出预算统一放在 `packages/shared/llm` 的 `TOKEN_BUDGET`：润色/正文/分页各 8192 tokens；本地 Ollama 同时把 `num_ctx` 提到 16384，云端 OpenAI 兼容端点 `max_tokens` 默认 8192，避免思考块与长中文被截断。
- `providers/openai-compatible.ts`：OpenCode Go OpenAI 兼容端点（`https://opencode.ai/inference/go/openai/v1`），默认预设 `hy4-flash`（Console 按量通道的 `hy4-flash-free` 仅限 OpenCode 客户端，外部调用 403，故不用）。API Key 只存服务端：本地开发由 Vite 代理（`vite/opencodeProxy.ts`，读 `.env.local` 的 `OPENCODE_API_KEY`）注入；生产由 Supabase Edge Function `opencode-llm` 持有 Secret（Vault），前端在 Vercel 上经 `vercel.json` rewrite 调同源 `/api/opencode/*`。本地 Ollama 探测失败且云端可用时，模型选择自动切到云端并显示 Hy4 flash（`useComicProvider` 的 auto-switch）。
- 审核门：一个项目只有一段本页故事，只有 `approved` 才进入小说全文；编辑/重写递增版本且不覆盖旧版本。
- `stages/s2.ts`：Provider 无关；`prompts/s2.md` 要求输出严格 JSON，本地解析并校验版式与格数；页面含缩略预览、版式切换、文案编辑、逐页审核与重新分页（版本递增）。
- 产物血缘：S2 只消费 S1 已通过正文；页面编辑会回到 `review` 并递增版本，通过后才进入 S3 的输入。
- 评测：`scripts/eval-s1.mjs` 用同一份想法对比 `qwen3:8b` / `14b` / `3.8:latest`，结果写入 `data/eval/`。

## 五、核心数据模型（`supabase/schema.sql`）

- `factory_tasks`：一个用户目标 = 一行；`status: draft → running → review → done`。
- `factory_steps`：任务拆解出的步骤，`pipeline` 指向生产线，`status` + `attempt/max_attempts` 支撑重试。
- `workflow_runs`：工作流执行记录（输入/输出 JSON、耗时、错误）；工作流引擎按 `queued` 顺序领取。
- `assets` / `asset_versions`：统一素材及版本，带 `kind`、`metadata`、`qa_status`；一次生成对应一个版本。

设计惯例（来自 one-hour 经验）：`create table if not exists` + `alter ... add column if not exists` 保持脚本可重复执行；RLS 限定 owner，服务端角色用 `SECURITY DEFINER` 函数做兜底；Realtime 表 `replica identity full` 才能拿到完整 UPDATE/DELETE 载荷；密钥只放服务端。

## 六、状态机与重试

```text
task:   draft ──拆解──> draft(steps) ──分配──> running ──全部执行──> review ──人工/Agent验收──> done
step:   pending ─> running ─> done ─(驳回)─> failed ─(重试)─> pending
run:    queued ─> running ─> succeeded | failed ─(attempt < max_attempts)─> queued
```

- 前端原型用定时器模拟执行；接后端后由 `workflow_runs` 队列驱动，前端只订阅状态。
- 失败重试在服务端做幂等（幂等键 + 乐观锁 `version`），避免多客户端重复领取同一任务。

## 七、扩展方式

- **新生产线**：在 `PIPELINES` 注册表增加 id / 名称 / 颜色 / 默认工作流，页面与数据结构不变。
- **新模型/工作流**：只改该产线的适配层；Workflow Engine 提供统一调用接口与队列。
- **新 Agent**：通过 Manager 的结构化接口读写任务与步骤，不直接操作 UI。

## 八、当前原型与后续路径

当前原型：首页功能图 → Manager 拆解/分配/执行/检查 → Comic Factory 渐进式卡片流（先只有「漫画项目」；建项目后加「漫画项目与故事」；点「创建第一页」后加「本页故事」S1；随后随审核进度依次出现本页分格 S2、分镜提示词 S3、整页出图与导出 S4，localStorage）→ 隐藏的 Prompt Engine。「模型调用」不再是卡片，改成各卡片都可打开的弹窗，默认 qwen4:35b。一个项目 = 一页漫画，S2 固定只出 1 页。S3 通过 `LLMProvider → PromptProvider` 桥接复用 Prompt Engine 的扩展、schema 校验与英文 Composer；只有 S2 已通过的页面才进入 S3，只有通过的提示词才进入 S4。

S4 出图两通道 + 云端占位：本地直连（仅 dev，`useComicLocalRender`）、本地连接器队列（`useComicConnectorRender`，远程 M1 Max 64GB 机器出图）；云端 tab 仅显示「云端生图功能，敬请期待。」（原 Comfy Router 通道已整套移除）。连接器模式下浏览器不直连本机 ComfyUI（Vercel 部署也够不到）：连接器进程（`scripts/comfy-connector/`，`npm run connector`）把本地保存的工作流原始 JSON 同步到 `comfy_workflows`、发心跳到 `comfy_connectors`，前端用同一套 `convertWorkflow` 转换并把提示词注入最终 API 图后写入 `comfy_jobs`，连接器领取、校验 checkpoint、投递本地 ComfyUI、下载结果传到 `comfy-renders` 桶并回写状态；取消靠 `cancel_requested`，运行中会调 ComfyUI 的 interrupt。队列管理页是 localhost-only 的 `/admin` 路由（`import.meta.env.DEV` 门禁，线上构建只显示不可用提示）：看连接器在线/ComfyUI 状态/已同步工作数，任务可停止、重新排队、删除。05 卡内部平铺展示（无分区标题、无展开/折叠）：本地时含连接状态、「刷新连接」与工作流选择，选连接器时工作流列表来自云端同步表、状态看心跳（卡片可见时每 3 秒轮询心跳，收起即停）；选云端 tab 时连接与工作流库隐藏且无生成按钮，导出与出图同属一个区块。出图时按项目在 S3 选定的风格找到对应工作流（01/02/03/04/06，05 隐藏），把 S2 版式与每格已通过的提示词拼成一个整页提示词（风格触发词只出现一次；明确「恰好 N 格」、排列方式、黑色分格框与白色沟槽，并说明格子不必是规则正方形、但绝不能被合并成一整张插画；逐格场景按阅读顺序标注位置与横/竖/方形；不要文字与气泡），一次提交生成一张 1024×1024 的正方形整页，不改写分镜内容、不注入负面词、不注入 LoRA。整页图通过审核后在同一张卡片里导出 PDF / CBZ / PNG（S5 已并入 S4，不再有单独的 07 卡片）。若工作流使用 CheckpointLoaderSimple，提交前会检查该 checkpoint 是否已安装。对白生成暂不支持，以后可作为独立模块恢复。

小说玩法：展开任意漫画的衍生创作里的「小说」，会把每页已通过的「本页故事」按页码拼成整本小说连贯阅读（左图右文，`lib/comicPlaza.ts` 的 `PlazaPage.story/storySource`）；在 03 卡点「跳过故事 · 自己写提示词」可完全留空故事直接写提示词出图，这类页面在小说里空出一章醒目留白。已发布到云端的留白页可社区投稿补写（`comic_page_fillins`，所有人可见、每人一票不可投自己；`lib/comicFillins.ts`），点赞达 `FILLIN_ADOPT_THRESHOLD`（3）由服务端 RPC `try_adopt_fillin` 写入 `comic_pages.story_text/story_source='community'` 并关闭其余投稿——前端投票后调用、入选即发刷新事件；未发布的本地漫画先存本地草稿（`novelDrafts`）。补写编辑器可点「AI 帮我写」用当前模型（本地 Ollama/云端 OpenCode，`lib/novelFillinAi.ts`，可选图片输入，不支持视觉时退回文本上下文）按本页画面生成故事；正式投稿前先硬性拦截不足 30 字，再由模型做相关性/通顺度初审（不通过显示理由拦截，模型不可用时放行；模型谎报字数/为空时以系统统计与文本重试兜底）。投稿者是匿名云身份（`lib/anonymousIdentity.ts` 由 uid 确定性生成昵称，存量投稿按 author_id 回推），自己的投稿可带确认框从云端删除（不限票数，已入选删除不撤销正式故事）；投稿卡片静止时只显示前几行正文，作者行/日期/进度/按钮在悬停或聚焦时揭示（触屏常显），长投稿可展开全文。已有正式故事的章节底部放「写故事」+「社区投稿（x）」双按钮（x 只算未入选投稿，零投稿时置灰）：点写故事打开同一补写编辑器（已发布投到本页社区、未发布存本地草稿），点社区投稿以适配小说深色主题的弹窗查看未入选投稿并投票（归档弹窗内的点赞按钮与留白页内联卡片同一套投票逻辑）；留白页仍是留白框＋内联可投票卡片（存量留白漫画）。故事通过时只存本地，云端不落任何记录；05 卡点「发布到广场」时才把本页的 `story_text`、提示词数据与整页图片一起上传（`comic_pages.story_text`，读取时随页带回）。广场顶部有三步玩法介绍横幅（画漫画 → 读小说 → 留白共创）。

社区续写新页：展开任意漫画的衍生创作区顶部有「创作新一页 / 投稿新一页」卡片（`ComicExtensions`，归属按 `comic.author` 与当前身份 `currentAuthor` 比较）。自己的漫画直接跳进创作台打开其项目并新建一页（本地无该项目时按同 id + 云端页数占位快照播种，发布只 upsert 新页行）；别人的漫画则播种一个带 `contributionFor` 标记的本地续写项目（新 id，标题/大纲继承原作、`pageIdea` 预填原作大纲与最近三页故事作前情，`lib/usePlazaNewPage.ts`），创作台顶部显示投稿横幅（`ComicCreator`），故事通过只存本地、不自动回写任何云端行，05 卡的发布按钮改为「投稿到社区」把整页图与故事作为投稿写入 `comic_page_submissions`（`lib/comicPageSubmissions.ts`，图片走 `lib/cloudPageUpload.ts` 的共享上传）。投稿须同时满足两个条件才会由服务端 RPC `try_adopt_page_submission` 追加为原作下一页（`story_source='community'`，无故事则留空）：社区投票达 `PAGE_SUBMISSION_ADOPT_THRESHOLD`（3，每人一票不可投自己）且原作者通过（`approve_page_submission`，仅项目 owner，行锁串行化避免页码冲突），先后顺序不限；原作者也可拒绝（`reject_page_submission`），投稿者可撤回自己未入册的投稿。投稿列表在展开页衍生创作区下方（`ComicPageSubmissions`：缩略图、故事摘录、投稿者与状态；待入册优先、已入册次之、已拒绝殿后），投票/通过入册后发 `COMIC_PUBLISHED_EVENT` 刷新广场。注意一个续写项目复用同一工作区续投时始终投其最新一页，入册后应新建一篇投稿（再次点卡片会回到同一项目，需先「创建下一页」）。

主页改版：首页现在是「漫画广场 + 漫画创作」两块。广场不复制数据，而是从 `ComicProject` 派生所有已通过审核的整页渲染（归档页、草稿页与当前页统一按页码排序），因此 06 卡片通过审核后新页面立刻出现；阅读器提供全屏沉浸、键盘 / 滑动 / 点击分区翻页、相邻页预加载与本地阅读进度。创作块即同一套六卡片流水线（`ComicCreator`，只挂在首页；旧的独立 `/comic` 路由已删除，访问会自动重定向首页）。所有本地数据统一经过 `lib/storage.ts` 的 `StorageAdapter` 与 `STORAGE_KEYS`；接入 Supabase 时只需替换适配器，键与未来表一一对应（`comic_projects` / `comic_pages` / `comic_reading_progress` / `comic_generation_logs` / `comic_generation_jobs`）。

旧页面的逐格图片与合成记录仍兼容：`lib/comicDeliver.ts` 保留 Canvas 合成（按 S2 版式拼成固定 1236×1236 的正方形整页：白底、漫画式黑色分格框与留白沟槽；1 格与 4 格完整显示，2 格 / 3 格填满格子并上下居中裁切），`lib/comicArchive.ts` 用零依赖的二进制写入器生成 PDF / CBZ，PNG 则由 Canvas 直接生成并由浏览器下载；当页面没有整页模型图时，06 卡片的导出会自动回退到这套合成结果。产物元数据（整页图版本、审核状态、导出记录）存 localStorage。门禁：整页图通过审核才能导出；错误显示在被点击的按钮下方。以后若要恢复气泡编辑器或多语言对白版本，可在 06 卡片内按小节再拆。
后续：接入 Supabase、Workflow Engine 与 Asset Library。

## 九、开发规约

详见 `AGENTS.md`：提交前 `npm run build` 与 `npm run lint` 必须通过；不主动 commit/push；单文件尽量 ≤200 行；输入框 Enter 必须接 `useImeEnter`；移动端列表 hover 不粘滞。

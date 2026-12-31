# AI Factory

> Language: **English** | [中文](README.zh-CN.md)

**Build your own AI Factory.** The insight behind this project: you don't need to find a single project that already implements everything — combine the best existing projects into one composable, extensible production platform that agents can operate directly.

Today it produces game assets; tomorrow the same architecture can produce comics, short dramas, ads, marketing images, video, music and sound effects. Every production line can add new models and workflows on its own, without rebuilding the whole system. This repo is a real experiment in finding that architecture — valuable groundwork for Oasis, AI game assets, and global short-drama products.

## Functional architecture

![AI Factory functional architecture](docs/architecture.svg)

```mermaid
flowchart TD
    M["AI Factory Manager<br/>Codex / Claude Code / local agents<br/>understand · decompose · assign · review"]
    S["Prompt Engine (internal, hidden)<br/>shared LLM service for comic / game / video"]
    G["Game Factory<br/>SpriteKiln"]
    V["Video Factory<br/>FlixML / Spool"]
    C["Comic Factory<br/>S1: Chinese outline → prose"]
    W["ComfyUI + MCP + Workflow Engine<br/>unified model calls · workflows · queue · status · retries"]
    A["Unified Asset Library<br/>management · versioning · QA · metadata · export"]

    M --> S --> G & V & C --> W --> A
```

## What the platform is made of

- 🧠 **AI Factory Manager** — Codex / Claude Code / local agents understand a request, break it into steps, assign each step to a production line, and review the results. This is the first module under active development.
- ✍️ **Prompt Engine** — a hidden internal service (the Prompt Studio card is no longer on the home page). It provides provider-agnostic LLM calls for Comic Factory S1 (outline polish, Chinese prose) and later game/video prompt work. Cloud OpenCode Go (Hy4 flash) and local Ollama plug into the same contract.
- 🎮 **Game Factory** — SpriteKiln: character sprites, tiles, UI and animation frames for games.
- 🎬 **Video Factory** — FlixML / Spool: short dramas, ads and promotional video.
- ✨ **Story Studio (创作故事)** — the fourth home tab: paste a web page URL → the server-side proxy extracts its images and text → local Ollama or cloud OpenCode refines a summary and narration → each image drives a ComfyUI image-to-image workflow for restyled variants → an image-to-video workflow animates them → a TTS workflow (preset voices, voice design, or local voices saved in Voice Studio) turns the narration into audio → merge clip + audio and download the final cut. The `/api/story/page` and `/api/story/image` routes are served by Vite middleware locally and by the Cloudflare Worker / Pages Function (plus a Vercel Function) in production.
- 🎙️ **Voice Studio (创作音色)** — the third home tab, dedicated to creating and collecting timbres across 6 languages with Qwen3-TTS 1.7B (VoiceDesign / CustomVoice / Base) and VoxCPM2 (5 ComfyUI workflows: design / clone / preset). Approved timbres are saved locally and synced to Supabase, and reused by Story Studio.
- 🎧 **Long-form narration engine (inside Story Studio)** — audiobook narration always uses the local engineering engine: the chosen timbre is locked as a fixed **Voice Identity** (one reference clip, transcript, seed, optionally an approved ~15 s article-prose "anchor take" reused as the fixed reference). Text can be split into 100 / 140 / 180-char segments, ~1200-char chapter takes, or one whole take; splitting never leaves isolated short segments, inserts designed sentence / paragraph / chapter pauses (natural / calm / brisk styles) and applies a target listening pace (chars/sec) that the master tempo-aligns per segment. Synthesis produces one candidate per segment and, when pace or optional local mlx-whisper transcript checks fail, up to two more candidates and keeps the best; only VoxCPM2 takes director cues (one article-level style plus a few section-level shifts; Qwen3 Base cloning rejects `instruct`). ffmpeg trims every segment, aligns loudness, and masters to -16 LUFS / ≤ -1.5 dBTP true peak in Ogg Opus (48 kbps). Backend lives in `services/audio-studio/` behind `/api/audio-studio` (Vite middleware); artifacts persist under `data/audio-studio/jobs/`.
- 📚 **Comic Factory** — our own self-designed pipeline, independent of third-party GPL code. S1–S4 are implemented: Chinese outline → prose → pagination → image prompts → one whole-page ComfyUI render → PDF/CBZ/PNG export. S4 reads the text-to-image workflows saved in local ComfyUI (refresh to load), assembles one square comic-page prompt from the S2 layout and the approved panel prompts, and submits it directly, with no rewrite or LoRA injection. Export is merged into the same card; there is no separate S5 card. Dialogue generation is intentionally disabled for now (no lettering stage).
- ⚙️ **ComfyUI + MCP + Workflow Engine** — one interface for model calls and workflow execution, with a shared queue, task state, and automatic error retry. New models/workflows plug in per production line.
- 🗂️ **Unified Asset Library** — one home for all outputs: asset management, version control, quality review, metadata and export.

## Design principles

1. **Compose instead of rewriting** — each production line is a plug-in; the platform supplies the queue, state, retry and asset layer.
2. **Agent-operable** — tasks, steps, runs and results are structured data an agent can read, write and verify.
3. **Extensible per line** — adding a model or workflow to one factory never requires changing the others.
4. **Server-side secrets only** — model keys live in Edge Functions / Vault, never in `VITE_` variables.

## Quick start

```bash
npm install
npm run dev
npm run build   # tsc + vite build
npm run lint    # ESLint
npm run deploy:cf     # build + deploy to Cloudflare Workers
npm run deploy:pages  # build + deploy to Cloudflare Pages
```

Cloudflare Workers deployment uses Workers static assets (`wrangler.jsonc`) with SPA fallback to `index.html`; `workers/opencode-proxy.js` forwards same-origin `/api/opencode/*` to the Supabase `opencode-llm` Edge Function that holds `OPENCODE_API_KEY`. Cloudflare Pages deployment uses `functions/api/opencode/[[path]].js` (Pages Functions) for the same forwarding, with automatic SPA fallback; the project is `ai-factory-lunarx` (`https://ai-factory-lunarx.pages.dev`). Vite inlines `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` at build time from `.env.local` (or CI env vars); `OPENCODE_API_KEY` stays server-side only.

Open the dev URL to see the factory map. Click **AI Factory Manager** for the task prototype, or **Comic Factory** for the S1–S4 pipeline. For local generation, keep `ollama serve` running; the dev server proxies `/ollama` to `127.0.0.1:11434`. Local models are detected automatically (`qwen4:35b`, `qwen3:8b`, `qwen3:14b`, `qwen3.8:latest`), with `qwen4:35b` selected by default. For image generation from the deployed (Vercel) site, a browser cannot reach a ComfyUI on your own machine — use the **connector** mode in card 05: run `npm run connector` locally (after applying `supabase/schema.sql`), it claims queued jobs, renders on your local ComfyUI and uploads results; manage the queue at `http://localhost:5173/admin` (local dev only). For cloud generation, switch to **OpenCode Go (Hy4 flash)**. The Go API key lives server-side only — `.env.local` for the dev proxy, or a Supabase secret (`supabase secrets set OPENCODE_API_KEY=…`) for the `opencode-llm` Edge Function in production; never a `VITE_` variable. When local Ollama is unreachable (e.g. on Vercel), the model picker auto-switches to the cloud model and shows `hy4-flash`.

Comic Factory S1: create a project with a title and a short idea, then generate one ~240-character Chinese story that fits a single comic page (3–4 panels, complete beginning-to-end beat). The old outline and prose cards are merged into one "本页故事" card. Approve / edit / rewrite the story; only the approved text feeds S2. One-click copy, a progress bar with a time estimate from recent calls, and a local call log are included. Reasoning blocks (`<thought>`/`<thinking>` tags, `reasoning_content` fields) are stripped locally.

Comic Factory S2: lay the approved story out as exactly one page of strict-JSON panels (layouts single / stack2 / stack3 / grid4). The page can be re-laid-out, edited and approved; only the approved page enters S3.

Comic Factory S3: feed each approved panel's note / prose into the hidden Prompt Engine to produce a structured image prompt. The S3 style dropdown offers only the five Comic Factory styles, each bound to a saved ComfyUI workflow and a LoRA trigger word. Panel prompts describe the scene only; the composer prepends the trigger word and leaves style wording and negative prompts to the workflow. Edit or copy each result, approve it or regenerate a single panel. Editing an S2 panel sends its prompt back to review; only approved prompts feed S4.

Comic Factory S4: assemble one whole-page prompt from the S2 layout and the approved panel prompts (style trigger once, each panel's scene in reading order, explicit panel count and arrangement), render a single square comic page through the style's ComfyUI workflow, then review/approve it and export PDF / CBZ / PNG from the same card. The card body is one flat block (no numbered sub-sections or collapsibles): the ComfyUI connection and workflow picker only show in local/connector mode and are hidden on the placeholder cloud tab (coming soon, no generate button). The old S5 export is merged in; pages created before this change still fall back to the canvas composition.

## Repository layout

```
apps/web/                       # Vite + React web app
  src/
    lib/        # data layer and hooks (no UI)
    components/ # reusable UI, including Comic Factory panels
    pages/      # Home / Manager / Comic Factory / Coming Soon
    styles/     # segmented CSS
services/prompt-engine/         # hidden shared prompt engine
  providers/ollama.ts           # local Ollama (image prompt + chat)
  prompts/ schemas/ composer/   # image prompt expansion assets
services/comic-factory/         # our own S1→S4 pipeline
  providers/openai-compatible.ts # OpenCode Go Hy4 flash / any OpenAI-compatible LLM
  providers/llm-as-prompt-provider.ts # LLMProvider → PromptProvider bridge
  prompts/s1.md, s2.md, outline.md # versioned, self-authored prompt templates
  stages/s1.ts                  # outline polish + Chinese prose expansion
  stages/s2.ts                  # strict-JSON pagination + validation
  stages/s3.ts                  # per-panel prompts via the Prompt Engine
  scripts/eval-s1.mjs           # compare 8B / 14B / 27B on the same outline
packages/shared/
  prompt-types/                 # image prompt contracts
  llm/                          # shared LLMProvider contract
docs/architecture.svg           # functional architecture diagram shown above
supabase/schema.sql             # reference design: tasks / steps / runs / assets
AGENTS.md                       # rules for agents working in this repo
ARCHITECTURE.md                 # design notes and planned architecture
```

> Prompt Studio is intentionally hidden from the home page; Prompt Engine is now a backend service used by Comic Factory and future factories.

## Roadmap

- [x] Factory map home page with clickable module cards
- [x] AI Factory Manager prototype (decompose → assign → execute → review)
- [x] Prompt Engine as a hidden shared service (Prompt Studio card removed)
- [x] Comic Factory S1: Chinese outline polish + prose segments with review gates
- [x] Comic Factory S2: storyboard / panel splitting
- [x] Comic Factory S3: per-panel prompts (reusing Prompt Engine)
- [x] Comic Factory S4: whole-page ComfyUI generation via saved T2I workflows
- [x] Comic Factory S5: PDF/CBZ/PNG export merged into the S4 card
- [ ] ComfyUI hand-off: submit the final prompt to the MiniMax H3 Image workflow
- [ ] Workflow Engine: unified queue, run state, retry and ComfyUI/MCP adapters
- [ ] Unified Asset Library: versions, QA, metadata, export
- [ ] Real production lines: SpriteKiln / FlixML·Spool / Comic Pipeline
- [ ] Agent automation: Codex / Claude Code / local agents driving the manager

---

[中文](README.zh-CN.md) · **English**

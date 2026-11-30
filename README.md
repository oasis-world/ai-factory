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
- ✍️ **Prompt Engine** — a hidden internal service (the Prompt Studio card is no longer on the home page). It provides provider-agnostic LLM calls for Comic Factory S1 (outline polish, Chinese prose) and later game/video prompt work. Cloud Gemma 4 and local Ollama plug into the same contract.
- 🎮 **Game Factory** — SpriteKiln: character sprites, tiles, UI and animation frames for games.
- 🎬 **Video Factory** — FlixML / Spool: short dramas, ads and promotional video.
- 📚 **Comic Factory** — our own self-designed pipeline, independent of third-party GPL code. S1–S5 are implemented: Chinese outline → prose → pagination → image prompts → ComfyUI panel images → page composition and whole-volume export. S4 offers a Qwen-Image-2.1 route that rewrites prompts (PE-T2I style) and injects Font + Manga LoRAs so dialogue is lettered into balloons during generation; existing SDXL/FLUX workflows remain selectable. **S5 combines page composition and export in a single card**, producing PDF/CBZ entirely in the browser — there is no separate lettering/editor stage because the model draws the dialogue.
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
```

Open the dev URL to see the factory map. Click **AI Factory Manager** for the task prototype, or **Comic Factory** for the S1–S5 pipeline. For local generation, keep `ollama serve` running; the dev server proxies `/ollama` to `127.0.0.1:11434`. Three local models are detected automatically (`qwen3:8b`, `qwen3:14b`, `qwen3.8:latest`). For cloud generation, switch to **Gemma 4** and enter a Gemini API key in the UI (self-hosted prototype stores it locally; production must keep it server-side).

Comic Factory S1: create a project with a Chinese outline, polish it, generate prose, then approve / edit / regenerate each segment. Only approved segments feed the novel text for S2. The page also has one-click copy buttons, a progress bar with a time estimate from recent calls (or model defaults for the first run), and a local call log (time, model, duration, tokens) opened via **查看调用日志**. The outline field has no clear× button. Gemma 4's `<thought>` blocks are stripped locally (we do not send `reasoning_effort` — Gemini rejects it with HTTP 400).

Comic Factory S2: paginate the approved prose into strict-JSON pages and panels (layouts single / stack2 / stack3 / grid4). Pages can be re-laid-out, edited and approved one by one; only approved pages enter S3.

Comic Factory S3: feed each approved panel's note / prose / dialogue into the hidden Prompt Engine to produce a structured image prompt, then compose the final English prompt. The style dropdown offers 20 merged Chinese presets in three groups (comic schools / painting & film / digital & fantasy); each preset carries its own English tag, targeted visual rules and exclusion terms, so switching styles changes the actual LLM request rather than just a label. Edit or copy each result, approve it or regenerate a single panel. Editing an S2 panel sends its prompt back to review; only approved prompts are meant for the future S4 image stage.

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
services/comic-factory/         # our own S1→S6 pipeline
  providers/openai-compatible.ts # Google Gemma 4 / any OpenAI-compatible LLM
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
- [x] Comic Factory S4: ComfyUI panel generation with Qwen-Image route
- [x] Comic Factory S5: page composition and PDF/CBZ export in one card
- [ ] ComfyUI hand-off: submit the final prompt to the MiniMax H3 Image workflow
- [ ] Workflow Engine: unified queue, run state, retry and ComfyUI/MCP adapters
- [ ] Unified Asset Library: versions, QA, metadata, export
- [ ] Real production lines: SpriteKiln / FlixML·Spool / Comic Pipeline
- [ ] Agent automation: Codex / Claude Code / local agents driving the manager

---

[中文](README.zh-CN.md) · **English**

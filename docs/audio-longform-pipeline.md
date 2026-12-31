# 长文音频工程流水线（P0 + P1）

服务端：`services/audio-studio/`（文本规划 → 逐段合成 → 质量门 → 母带），本地接口 `/api/audio-studio`。

## 1. 文本规划（`segment-text.ts` + `director.ts` + `plan.ts`）

- **分段模式**（`chunkTarget`）：
  - `100 / 140 / 180` 字：按句群切分，段落短于 60 字会并入邻段（标题、单句不再单独成段），不在逗号处收尾；返回每个分段后的边界类型 `boundaryAfter`（`sentence` / `paragraph` / `chapter`）。
  - `1200`（`CHAPTER_TAKE_CHUNK`）：按段落边界 DP 均衡切章（约 1200 字/章），每章一次连续生成，章间边界类型 `chapter`。
  - `0`（`FULL_NARRATION_CHUNK`）：整篇一次。
- **停顿设计**（`PAUSE_TABLE`，停顿在母带里单独插入，不受 atempo 影响）：
  - `natural`：句间 0.20s / 段间 0.50s / 章间 1.00s
  - `calm`：0.28 / 0.70 / 1.25
  - `brisk`：0.14 / 0.36 / 0.75
- **朗读导演**（仅当引擎接受 `instruct`，即非 Qwen3 Base 克隆且 `expressive=true`）：
  - 一次 LLM 调用产出全篇总基调 `style` + 最多 4 条段落转折提示 `sections[{part, cue}]`，同一段落内保持同一提示；
  - LLM 不可用时回退：章长段按章给启发式提示，小分段全篇共用一条提示；
  - Qwen3 Base 克隆不接受 `instruct`，直接返回固定平稳提示，不花 LLM 调用。

## 2. 逐段合成与质量门（`segment.ts` + `quality.ts` + `asr.ts`）

- 每段先合成 1 个候选；不达标时最多再补 2 个候选（seed 偏移、温度略降），按综合分取最优并落盘为 `seg-XXX.wav`。
- 判定：
  - 退化检查：时长过短视为合成失败（沿用）；
  - 语速门（有 `targetPace` 时）：所需 atempo = `targetPace / 原始发声语速`，必须落在 `[0.66, 1.25]` 内，否则标记 `pace_fast` / `pace_slow`；
  - 文本门（本地 ASR 可用且未设 `AUDIO_STUDIO_ASR=off`）：转写与原文 CER > 0.35，或转写长度比（转写字数/原文字数）落在 `[0.78, 1.30]` 之外，视为漏句/重复/串语种失败；同音字、英文专名的小误差只记入 `asrCer` 不触发重试。
- 记录字段：`speechPace`、`asrCer`、`candidates`、`gate`、`tempo`。

### ASR 配置（可选）

自动探测顺序：`AUDIO_STUDIO_ASR_PYTHON` → `data/eval/asr-venv/bin/python` → ComfyUI Desktop 自带 venv（含 openai-whisper）→ `python3`；找到带 `mlx_whisper` 的解释器优先用 MLX，否则用 `whisper`。

- `AUDIO_STUDIO_ASR=off`：关闭文本校验；
- `AUDIO_STUDIO_ASR_PYTHON=/path/to/python`：指定解释器；
- `AUDIO_STUDIO_ASR_MODEL=...`：MLX 默认 `mlx-community/whisper-small-mlx`，openai-whisper 默认 `base`（首次使用需下载模型，约 140MB；中文建议用 `small` 以获得更低 CER）。MLX 与 openai-whisper 中文转写都会附带简体提示词，减少繁体输出导致的误判。

## 3. 母带（`vite/audioStudioFfmpeg.ts`）

1. 每段首尾 -40dB 裁静音（保留 0.05s / 0.08s 缓冲）；
2. 每段响度对齐到 -20 LUFS（±10/+8dB 内）；
3. **语速校准**：给了 `targetPace`（目标听感语速，字/秒，按发声时长计）时，每段单独计算 `atempo = clamp(targetPace / 原始发声语速, 0.66, 1.25)`；否则沿用旧版全局 `speed`；
4. 淡入淡出 15ms → atempo → 按 `gapBeforeSec` 插入设计停顿 → 拼接；
5. 成片统一 -16 LUFS、真峰值 ≤ -1.5 dBTP（静态增益优先，峰值不够时 look-ahead limiter 只削峰）；
6. 回写成片实测时长、语速 `listenPace`、各段实际 `tempo`。

## 4. 前端控件（Story Studio 卡片 03 / 04）

- 引擎（Qwen3 Base / VoxCPM2）、每段字数（100 / 140 / 180 / 长段约 1200 / 整篇）、目标语速（3.5 / 4.0 / 4.5 字/秒）、停顿风格（自然 / 舒缓 / 紧凑）。
- 默认：Qwen3 Base · 140 字 · 4.0 字/秒 · 自然停顿；旧版本地保存的 `speed` 设置会自动映射到对应目标语速。
- 「长文定妆音」：用当前音色先读一段文章旁白（约 15 秒），确认后保存为 `voice.anchorRef / anchorText`，之后所有长文优先以它为固定参考。

## 5. 本地 Pokka 1.1 长文引擎（不依赖 ComfyUI）

- **安装**（项目根目录）：
  ```bash
  /opt/homebrew/bin/python3.12 -m venv data/venvs/pokka
  data/venvs/pokka/bin/pip install pokka-tts==1.2.0
  ```
- **权重**：`data/pokka/pokka-q8/`（约 500MB）。可用
  `HF_HUB_DISABLE_XET=1 data/venvs/pokka/bin/hf download bgub/pokka --include "pokka-q8/*" --local-dir data/pokka` 下载；
  该目录不存在时 worker 会回退到 HuggingFace `bgub/pokka` 自动下载。
- **合成路径**：`/api/audio-studio` 首个 Pokka 任务会拉起常驻 Python worker（`services/audio-studio/pokka_worker.py`，默认 Metal 后端，约 1–2 秒加载）；每个分段调用 `PokkaTTS.generate` 输出 24kHz 单声道 WAV，再走与 ComfyUI 相同的质量门（语速门 / 可选 ASR）与 ffmpeg 母带。
- **截断防护（重要）**：Pokka 默认每块 `max_steps=300`（约 24 秒），中文一块约 130 字自然朗读常超过 24 秒，尾部会被硬截断（表现为“念几句就丢词”）。worker 显式传入按文本长度放大的 `max_steps`（`max(600, min(2000, 8*字数+200))`），并在任何内部块 `hit_cap` 时加倍重试，避免丢词。
- **中文年份读法**：Pokka 的中文归一化只把 `2026年` 识别为年份；裸写 `2026，…` 会按基数读成 `二千零二十六`。worker 在合成前把独立出现的 4 位年份（1900–2099，排除数量/日期/区间上下文）改写成逐位读法：`2026，关于…` → `二零二六，关于…`、`2026 年` → `二零二六年`；`~`/`～` 区间改写为「到」；其余日期/区间/金额仍交给 Pokka 归一化。
- **前端**：创作故事 03「有声故事书」/ 04「文字配音」的「长文工程引擎」默认第一项为 `Pokka 1.1 · 完整版 421M · 本地 Metal`；不再提供 Pokka 内置音色，改为使用「我的音色」里所选音色的参考音频做零样本克隆（`anchorRef` → `referenceRef` → `audio`，取前 10 秒有效语音，由 `encode_voice` 编码并在 worker 内缓存），也不调用 Ollama 朗读导演。
- **参考音频上传**：生成前前端把参考音频 `POST /api/audio-studio/pokka/voices?ext=wav` 存到 `data/audio-studio/pokka-voices/<内容哈希>.<ext>`，任务 identity 用 `pokkaVoiceRef` 引用；worker 收到 `voice_file` 后调用 `PokkaTTS.encode_voice(file, max_seconds=10.0)` 克隆。
- **环境变量**：`AUDIO_STUDIO_POKKA_PYTHON`（默认 `data/venvs/pokka/bin/python`）、`POKKA_MODEL`（默认本地 `data/pokka`，否则 `bgub/pokka`）、`POKKA_VARIANT`（`pokka` / `mini`）、`POKKA_BACKEND`（`auto` / `metal` / `cpu`）。
- **实测（M1 Max 64GB，2026-12-31）**：1225 字文章、140 字分段（10 段）、目标 4.0 字/秒 + natural 停顿 → 母带 269.1 秒、实际听感 3.91 字/秒；整任务 54.6 秒（含每段 whisper ASR 校验与 ffmpeg 母带），约 4.9× 实时。关闭 ASR（`AUDIO_STUDIO_ASR=off`）后更快。

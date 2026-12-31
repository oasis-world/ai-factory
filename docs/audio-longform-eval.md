# 长文音频对照评测脚本（Round 1）

脚本位置：`scripts/eval-audio-longform.ts`，辅助模块在 `scripts/audio-eval/`。
产物目录（已 gitignore）：`data/eval/audio-longform/round1/`，包含 `manifest.json`、`jobs/`、`metrics.json`、`report.md`。

## 用法

```bash
node scripts/eval-audio-longform.ts --dry-run       # 只打印对照矩阵，不跑任务
node scripts/eval-audio-longform.ts --analyze-only  # 只分析已完成任务 + 历史基线
node scripts/eval-audio-longform.ts                 # 续跑未完成任务，然后分析出报告
node scripts/eval-audio-longform.ts --force         # 全部重跑（含重新生成锚点参考）
# 或：npm run eval:audio -- --dry-run
```

依赖：本机 ComfyUI（`127.0.0.1:8188`）与 Ollama（VoxCPM2 生成朗读提示词用）；任务串行提交，产出写入 `data/eval/audio-longform/round1/jobs/<jobId>/`，不污染 `data/audio-studio/jobs/`，也不经过 Vite dev server。可随时中断后重跑续上（manifest 记录已完成配置）。

## Round 1 对照矩阵

固定条件：音色「醇厚男声」、seed `3224321165`、文章 `data/eval/audio-longform/fixtures/article-1225.txt`（1225 字）与 `article-4987.txt`（4987 字）。

| 配置 | 说明 |
|---|---|
| `A-qwen-100-greet` / `A-qwen-180-greet` / `A-qwen-full-greet` | 同音色/种子下对比 100 / 180 / 整篇一次（140 字基线复用历史任务） |
| `A-qwen-140-anchor` | 同音色改用「文章旁白锚点」（先说一段 60 字文章旁白成片，再拿它当参考音频） |
| `A-vox-140-anchor` | VoxCPM2 引擎对照（同样 140 字、锚点参考） |
| `B-qwen-chapters-greet` | 4987 字按段落 DP 切成 4 章（约 1250 字/章），每章「整篇一次」，验证长段 take |
| `B-qwen-140-anchor` | 4987 字 + 140 字分段 + 锚点参考（对比历史 140 基线） |
| 历史复用/对照行（`*`） | 直接分析 `data/audio-studio/jobs/` 中已完成任务，不重新生成 |

说明：0.9× / 1.0× 是成片 ffmpeg `atempo`，对 TTS 采样无影响，因此不重复生成；报告里用「实际语速」反映不同倍速的听感差异。

## 指标

- 发声语速：去掉段首/段尾静音（-40 dB）后，发声字数 / 语音秒数；原始语速（含 TTS 自带静音）另算但只用于诊断。
- 语速 CV、快慢比（max/min）、异常段（偏离中位数 >15%）：衡量段与段之间的速度/节奏一致性。
- 段间响度差：各段 `ebur128` 积分响度（LUFS）极差；「章长段」组取各章成片母带响度极差。
- 停顿：成片音频 ≥0.2 s 的静音（-35 dB）次数/分、中位、p90、最长、长停顿（≥0.6 s）数量。
- 成片 LUFS / 真峰值、实际语速（全文发声字数 / 成片时长）、耗时与 RTF（耗时 / 成片时长）。
- 文本完整度：分段文本拼回原文比对（仅检查是否丢字，不等价于读音正确）。

## Round 1 结果摘要（2026-12-31，完整表格见 `round1/report.md`）

- 1225 字·Qwen3·问候参考：100 / 140 / 180 字分段的发声音速 CV = 0.071 / 0.064 / 0.058，实际语速 3.42 / 3.53 / 3.58 字/秒；整篇一次原生语速 5.10 字/秒（实际 4.59），明显变快。
- 参考音频（问候 5s → 文章旁白锚点 ~15s，140 字段）：CV 0.064→0.055（1225 字）、0.070→0.061（4987 字），快慢比 1.44→1.35（4987 字）；有小幅但一致的收益，不是决定性因素。
- 4987 字·4 章长段（≈1250 字/章，DP 段落切分）vs 140 字分 51 段：边界数 3 vs 50，跨章 CV 0.013 vs 0.070，快慢比 1.04 vs 1.44，章间响度差 0.4 dB vs 段间 2.4 dB，耗时 321s vs 453s；**但同 0.9× 下实际语速 5.00 vs 4.12 字/秒（快 21%），回到 4.12 需约 0.74× 的 atempo**。
- VoxCPM2（140 字·锚点）：CV 0.123、异常段 23%、快慢比 1.58、耗时 191s；一致性明显弱于 Qwen3（CV 0.055）。
- 结论（待人工试听与 ASR 复核）：Qwen3 保持默认引擎；140 字 + 0.90× 保持当前默认（100 字可下掉）；锚点参考值得接入；章长段是提升一致性的最大杠杆，但上线前必须先解决原生语速偏快（扩展慢速档位或候选挑选）。

## P1 之后的流水线（Round 1 数据是旧版基线，Round 2 待重跑）

Round 1 跑完后代码已按 P0 + P1 升级：分段最小 60 字（短段并入邻段、不在逗号收尾）、边界类型驱动停顿（自然/舒缓/紧凑）、文章级导演提示、目标语速 + 母带逐段语速校准、候选质量门（语速 + 可选本地 ASR）、母带逐段静音裁剪/响度对齐/-16 LUFS。详见 `docs/audio-longform-pipeline.md`。因此 Round 1 的 100/140/180 分段数字与现行切分口径不同（段数更少、无孤立短段），新一轮对照（Round 2）应把 ASR 错字率、章内漂移和实际听感评分纳入，用来确认“长段 + 4.0 字/秒”是否升为默认。

## 局限与后续

- 未包含 ASR 文本准确率、说话人/音高一致性（embedding / F0）、主观听感评分；本轮用于**参数筛选**，默认值仍需试听确认。
- 长段 take 目前用「多章整篇一次任务」模拟，正式实现还需要在 `services/audio-studio/plan.ts` 增加按章/按句群合并的长段切分。
- 增加 ASR 与音高/音色指标时，可在 `scripts/audio-eval/metrics.ts` 里追加字段并在 `report.ts` 扩展表格列。

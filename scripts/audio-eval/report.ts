/** Markdown report renderer for the round-1 long-form audio eval. */

import type { EvalRow } from './metrics.ts'

const f = (value: number | null | undefined, digits = 2): string =>
  value === null || value === undefined || !Number.isFinite(value) ? '—' : value.toFixed(digits)
const pct = (value: number): string => `${(value * 100).toFixed(0)}%`

const GROUP_ORDER: Record<string, number> = { A: 0, B: 1, context: 2 }
const ENGINE_ORDER: Record<string, number> = { qwen3: 0, voxcpm2: 1 }
const REF_ORDER: Record<string, number> = { '问候参考(5s)': 0, '文章旁白锚点(~15s)': 1 }

function sortRows(rows: EvalRow[]): EvalRow[] {
  return [...rows].sort((a, b) =>
    (GROUP_ORDER[a.group] ?? 9) - (GROUP_ORDER[b.group] ?? 9)
    || (ENGINE_ORDER[a.engine] ?? 9) - (ENGINE_ORDER[b.engine] ?? 9)
    || (REF_ORDER[a.ref] ?? 9) - (REF_ORDER[b.ref] ?? 9)
    || a.chunkTarget - b.chunkTarget
    || a.speed - b.speed)
}

function label(row: EvalRow): string {
  return `**${row.key}**<br>${row.label}${row.source === 'history' ? '（历史复用）' : ''}`
}

export interface FailedRun { key: string; status: string; error?: string }

export function renderReport(rows: EvalRow[], failed: FailedRun[], generatedAt: string): string {
  const sorted = sortRows(rows)
  const lines: string[] = []
  lines.push('# 长文音频对照评测 · Round 1')
  lines.push('')
  lines.push(`生成时间：${generatedAt}`)
  lines.push('')
  lines.push('**固定条件**：同一音色「醇厚男声」、同一 seed（3224321165）、同一篇 1225 字文章（快速矩阵）与 4987 字文章（长文验证）；0.9× / 1.0× 只是成片 ffmpeg atempo，对 TTS 采样本身没有影响，故不重复生成。')
  lines.push('')
  lines.push('**指标口径**：')
  lines.push('- 发声语速 = 去掉段首/段尾静音（-40 dB）后的语音字数/秒；语速 CV = 标准差/均值，越小越稳；快慢比 = 最快段/最慢段；异常段 = 偏离中位数 >15% 的段占比。')
  lines.push('- 段间响度差 = 各段 ebur128 积分响度（LUFS）极差；对于「章长段」组，取各章成片母带响度极差（每章各自峰值归一化）。')
  lines.push('- 停顿 = 成片音频中 ≥0.2 s 的静音（-35 dB），停顿/分 = 每分钟次数；长停顿 = ≥0.6 s 的次数。')
  lines.push('- 实际语速 = 全文发声字数 / 成片总时长；RTF = 生成耗时 / 成片时长。')
  lines.push('- 「章长段」= 把 4987 字按段落边界切成 4 章（约 1250 字/章），每章用「整篇一次」单独生成，模拟长段一次生成；段数记为 4 次 take。')
  lines.push('')
  lines.push('## 表 1 · 语速与段间一致性')
  lines.push('')
  lines.push('| 配置 | 段数/章数 | 段字数 min/中位/max | 短段(<30字) | 发声音速中位 | 语速CV | 快慢比 | 异常段 | 段间响度差(dB) | 成片时长(min) | 实际语速(字/s) |')
  lines.push('|---|---|---|---|---|---|---|---|---|---|---|')
  for (const row of sorted) {
    lines.push(`| ${label(row)} | ${row.takes} | ${row.segChars.min}/${f(row.segChars.median, 0)}/${row.segChars.max} | ${row.shortSegments} | ${f(row.speechPace.median)} | ${f(row.speechPace.cv, 3)} | ${f(row.speechPace.ratio)}× | ${pct(row.outliers)} | ${f(row.loudnessSpread, 1)} | ${f(row.audioSec / 60, 1)} | ${f(row.listeningPace)} |`)
  }
  lines.push('')
  lines.push('> 段数/章数：普通任务 = 生成的段数；「章长段」= 4 个整章 take（每章 1 段）。')
  lines.push('')
  lines.push('## 表 2 · 停顿、母带与耗时')
  lines.push('')
  lines.push('| 配置 | 停顿/分 | 停顿中位(s) | 最长停顿(s) | 长停顿(≥0.6s) | 成片LUFS | 真峰值(dBFS) | 耗时(s) | RTF | 备注 |')
  lines.push('|---|---|---|---|---|---|---|---|---|---|')
  for (const row of sorted) {
    lines.push(`| ${label(row)} | ${f(row.pauses.perMin, 1)} | ${f(row.pauses.median)} | ${f(row.pauses.max)} | ${row.pauses.long} | ${row.finalLufs === null ? '各章独立' : f(row.finalLufs, 1)} | ${f(row.finalPeak, 1)} | ${f(row.elapsedSec, 0)} | ${f(row.rtf, 2)} | ${row.note ?? ''}${row.textIntact ? '' : ' · ⚠文本不完整'} |`)
  }
  lines.push('')
  if (failed.length) {
    lines.push('## 未完成 / 失败的任务')
    lines.push('')
    for (const item of failed) lines.push(`- ${item.key}: ${item.status}${item.error ? ` · ${item.error}` : ''}`)
    lines.push('')
  }
  lines.push('## 自动观察（仅按指标计算，不替代试听）')
  lines.push('')
  for (const line of observations(rows)) lines.push(`- ${line}`)
  lines.push('')
  lines.push('## 局限')
  lines.push('')
  lines.push('- 本轮不包含 ASR 文本准确率、说话人/音高一致性（embedding / F0）与主观听感评分；结论适用于**参数筛选**，最终默认值需配合人工试听确认。')
  lines.push('- 单段/整篇一次生成只有一个 take，无法计算段间 CV，只能看实际语速、耗时与内容完整度。')
  lines.push('- 历史复用行与新建行同音色、同 seed、同文本；历史对照行（`*` 且备注为历史对照）音色或倍数不同，仅作背景参考。')
  lines.push('')
  return `${lines.join('\n')}\n`
}

function find(rows: EvalRow[], key: string): EvalRow | undefined {
  return rows.find((r) => r.key === key || r.key === `${key}*`)
}

function observations(rows: EvalRow[]): string[] {
  const out: string[] = []
  const aChunk = ['A-qwen-100-greet', 'A-qwen-140-greet', 'A-qwen-180-greet', 'A-qwen-full-greet']
    .map((k) => find(rows, k)).filter((r): r is EvalRow => !!r)
  if (aChunk.length >= 2) {
    out.push(`**1225 字段长对比**（同音色/seed/问候参考）：${aChunk.map((r) => `${r.chunkTarget === 0 ? '整篇' : `${r.chunkTarget}字`}→段数 ${r.takes}、CV ${r.speechPace.cv === null ? '单take' : f(r.speechPace.cv, 3)}、异常 ${pct(r.outliers)}、实际语速 ${f(r.listeningPace)}`).join('；')}`)
  }
  const anchorPairs: Array<[string, string, string]> = [
    ['A-qwen-140-greet', 'A-qwen-140-anchor', '1225字·140字段'],
    ['B-qwen-140-greet', 'B-qwen-140-anchor', '4987字·140字段'],
  ]
  for (const [beforeKey, afterKey, name] of anchorPairs) {
    const before = find(rows, beforeKey)
    const after = find(rows, afterKey)
    if (before && after) {
      out.push(`**参考音频对比（${name}）**：问候参考 → 文章旁白锚点，CV ${f(before.speechPace.cv, 3)} → ${f(after.speechPace.cv, 3)}，快慢比 ${f(before.speechPace.ratio)}× → ${f(after.speechPace.ratio)}×，异常段 ${pct(before.outliers)} → ${pct(after.outliers)}，响度差 ${f(before.loudnessSpread, 1)} → ${f(after.loudnessSpread, 1)} dB，实际语速 ${f(before.listeningPace)} → ${f(after.listeningPace)} 字/秒`)
    }
  }
  const chapter = find(rows, 'B-qwen-chapters-greet')
  const b140 = find(rows, 'B-qwen-140-greet')
  if (chapter && b140) {
    out.push(`**4987 字：4 章长段 vs 140 字分 51 段**：边界数 ${chapter.takes - 1} vs ${b140.takes - 1}；跨章 CV ${f(chapter.speechPace.cv, 3)} vs 段间 CV ${f(b140.speechPace.cv, 3)}；快慢比 ${f(chapter.speechPace.ratio)}× vs ${f(b140.speechPace.ratio)}×；异常 ${pct(chapter.outliers)} vs ${pct(b140.outliers)}；章间响度差 ${f(chapter.loudnessSpread, 1)} vs 段间 ${f(b140.loudnessSpread, 1)} dB；耗时 ${f(chapter.elapsedSec, 0)}s vs ${f(b140.elapsedSec, 0)}s`)
  }
  if (chapter && b140 && chapter.listeningPace > 0 && b140.listeningPace > 0) {
    const slowTo = (b140.speed * b140.listeningPace) / chapter.listeningPace
    out.push(`**章长段的代价——原生语速偏快**：同为 0.9×，章长段实际听感语速 ${f(chapter.listeningPace)} 字/秒，比 140 分段的 ${f(b140.listeningPace)} 快 ${pct(chapter.listeningPace / b140.listeningPace - 1)}（原生发声语速 ${f(chapter.speechPace.median)} vs ${f(b140.speechPace.median)} 字/秒）；要回到 140 分段的听感速度需约 ${f(slowTo, 2)}× 的 atempo（当前档位最低 0.85×）。采用章长段前需先解决长段原生语速偏快，或扩展倍速档位。`)
  }
  const qwen = find(rows, 'A-qwen-140-anchor')
  const vox = find(rows, 'A-vox-140-anchor')
  if (qwen && vox) out.push(`**引擎对比（1225字·140字·锚点参考）**：Qwen3 vs VoxCPM2 → CV ${f(qwen.speechPace.cv, 3)} vs ${f(vox.speechPace.cv, 3)}，快慢比 ${f(qwen.speechPace.ratio)}× vs ${f(vox.speechPace.ratio)}×，异常段 ${pct(qwen.outliers)} vs ${pct(vox.outliers)}，耗时 ${f(qwen.elapsedSec, 0)}s vs ${f(vox.elapsedSec, 0)}s`)
  const done = rows.filter((r) => r.status === 'done' && r.listeningPace > 0)
  if (done.length) {
    const paces = done.map((r) => r.listeningPace).sort((a, b) => a - b)
    const mid = paces[Math.floor(paces.length / 2)]
    out.push(`**0.9× 的实际听感语速**：${f(paces[0])}–${f(paces[paces.length - 1])} 字/秒（中位 ${f(mid)}，约 ${Math.round(mid * 60)} 字/分）。这由模型原生语速与全局 atempo 共同决定；要调“朗读节奏”，改 atempo 只会整体变快/变慢，不会增加停顿或情绪。`)
  }
  if (rows.some((r) => !r.textIntact)) out.push('⚠️ 有任务的分段文本拼接后与原文不一致，请检查切分逻辑。')
  return out
}

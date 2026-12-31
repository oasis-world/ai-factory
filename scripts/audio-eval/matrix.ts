/** Round-1 eval fixtures, fixed voice identity, run specs and history rows. */

import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { VoiceIdentity } from '../../services/audio-studio/types.ts'
import type { EvalGroup, RowMeta } from './metrics.ts'

export const EVAL_DIR = join(process.cwd(), 'data', 'eval', 'audio-longform')
export const ROUND_DIR = join(EVAL_DIR, 'round1')
export const JOBS_DIR = join(ROUND_DIR, 'jobs')
export const ANCHOR_DIR = join(EVAL_DIR, 'anchors')
export const MANIFEST_FILE = join(ROUND_DIR, 'manifest.json')
export const HISTORY_JOBS_DIR = join(process.cwd(), 'data', 'audio-studio', 'jobs')

export type ArticleId = 'a1225' | 'a4987'
export type EngineId = 'qwen3' | 'voxcpm2'
export type RefKind = 'greet' | 'anchor'

const FIXTURES: Record<ArticleId, string> = {
  a1225: 'article-1225.txt',
  a4987: 'article-4987.txt',
}

/** Fixed Voice Identity taken from the 4987-char baseline job (醇厚男声, seed 3224321165). */
export const BASE_IDENTITY: VoiceIdentity = {
  id: 'eval-voice-houchu',
  title: '醇厚男声',
  language: 'mandarin',
  engine: 'qwen3',
  engineLabel: 'Qwen3-TTS 1.7B Base 克隆',
  workflowPath: '07_音频/tts_qwen3_base_clone.json',
  referenceFile: 'ai-factory-story-identity-1798693577579.flac',
  referenceText: '你好，很高兴认识你。希望今天的声音，能给你带来一点好心情。',
  seed: 3224321165,
}

/** Article-prose anchor take the voice reads before long-form narration starts. */
export const ANCHOR_TEXT = '夜深了，城市慢慢安静下来。窗外偶尔驶过的车声，像是替这一天轻轻画上句号。这样的时刻，总让人想起那些被匆忙盖过的细节。'

export const ENGINES: Record<EngineId, { engineLabel: string; workflowPath: string }> = {
  qwen3: { engineLabel: 'Qwen3-TTS 1.7B Base 克隆', workflowPath: '07_音频/tts_qwen3_base_clone.json' },
  voxcpm2: { engineLabel: 'VoxCPM2 MLX Clone', workflowPath: '07_音频/tts_voxcpm2_clone.json' },
}

export const REF_LABEL: Record<RefKind, string> = {
  greet: '问候参考(5s)',
  anchor: '文章旁白锚点(~15s)',
}

export interface RunSpec {
  key: string
  group: EvalGroup
  article: ArticleId
  engine: EngineId
  chunkTarget: number
  speed: number
  ref: RefKind
  chapters?: number
  label: string
}

export const articleLabel: Record<ArticleId, string> = { a1225: '1225字', a4987: '4987字' }

function spec(
  key: string, group: EvalGroup, article: ArticleId, engine: EngineId,
  chunkTarget: number, ref: RefKind, extra: Partial<RunSpec> = {},
): RunSpec {
  const chunk = chunkTarget === 0 ? '整篇一次' : `${chunkTarget}字`
  const engineName = engine === 'qwen3' ? 'Qwen3' : 'VoxCPM2'
  return {
    key, group, article, engine, chunkTarget, speed: 0.9, ref,
    label: `${engineName} · ${chunk} · ${REF_LABEL[ref]} · ${articleLabel[article]}`,
    ...extra,
  }
}

/** New jobs round 1 actually submits (sequential on ComfyUI). */
export const SPECS: RunSpec[] = [
  spec('A-qwen-100-greet', 'A', 'a1225', 'qwen3', 100, 'greet'),
  spec('A-qwen-180-greet', 'A', 'a1225', 'qwen3', 180, 'greet'),
  spec('A-qwen-full-greet', 'A', 'a1225', 'qwen3', 0, 'greet'),
  spec('A-qwen-140-anchor', 'A', 'a1225', 'qwen3', 140, 'anchor'),
  spec('A-vox-140-anchor', 'A', 'a1225', 'voxcpm2', 140, 'anchor'),
  spec('B-qwen-chapters-greet', 'B', 'a4987', 'qwen3', 0, 'greet', {
    chapters: 4, label: 'Qwen3 · 4章长段(≈1250字/章) · 问候参考 · 4987字',
  }),
  spec('B-qwen-140-anchor', 'B', 'a4987', 'qwen3', 140, 'anchor'),
]

export interface HistorySpec {
  key: string
  jobId: string
  group: EvalGroup
  label: string
  note: string
  engine: string
  chunkTarget: number
  speed: number
  ref: string
}

/** Completed jobs already on disk, analyzed with the same metrics for comparison. */
export const HISTORY: HistorySpec[] = [
  {
    key: 'A-qwen-140-greet*', jobId: 'as-1798671532999-9yb5v', group: 'A',
    label: 'Qwen3 · 140字 · 问候参考 · 1225字', note: '历史复用(同音色/seed)',
    engine: 'qwen3', chunkTarget: 140, speed: 0.9, ref: '问候参考(5s)',
  },
  {
    key: 'B-qwen-140-greet*', jobId: 'as-1798693577602-udshs', group: 'B',
    label: 'Qwen3 · 140字 · 问候参考 · 4987字', note: '历史复用(同音色/seed)',
    engine: 'qwen3', chunkTarget: 140, speed: 0.9, ref: '问候参考(5s)',
  },
  {
    key: 'A-vox-180-anchor-1.0*', jobId: 'as-1798591051695-5dw3u', group: 'context',
    label: 'VoxCPM2 · 180字 · 文章旁白参考 · 1.0× · 1225字', note: '历史对照(女声1)',
    engine: 'voxcpm2', chunkTarget: 180, speed: 1, ref: '文章旁白参考(~15s)',
  },
  {
    key: 'B-qwen-180-greet-1.0*', jobId: 'as-1798692164770-mjlar', group: 'B',
    label: 'Qwen3 · 180字 · 问候参考 · 1.0× · 4987字', note: '历史对照(同音色)',
    engine: 'qwen3', chunkTarget: 180, speed: 1, ref: '问候参考(5s)',
  },
  {
    key: 'A-qwen-full-anchor-1.0*', jobId: 'as-1798641021001-hmwxx', group: 'context',
    label: 'Qwen3 · 整篇一次 · 文章旁白参考 · 1.0× · 1225字', note: '历史对照(男声)',
    engine: 'qwen3', chunkTarget: 0, speed: 1, ref: '文章旁白参考(~15s)',
  },
]

export async function readArticle(article: ArticleId): Promise<string> {
  return (await readFile(join(EVAL_DIR, 'fixtures', FIXTURES[article]), 'utf8')).trim()
}

/** Split text into contiguous chapters at paragraph boundaries (DP-balanced chars). */
export function splitChapters(text: string, parts: number): string[] {
  const paras = text.split(/\n+/).map((p) => p.trim()).filter(Boolean)
  const n = paras.length
  if (n <= parts) return paras
  const prefix = [0]
  for (const para of paras) prefix.push(prefix[prefix.length - 1] + para.length)
  const target = prefix[n] / parts
  const cost = (i: number, j: number): number => ((prefix[j] - prefix[i]) - target) ** 2
  const dp: number[][] = Array.from({ length: parts + 1 }, () => new Array<number>(n + 1).fill(Infinity))
  const cut: number[][] = Array.from({ length: parts + 1 }, () => new Array<number>(n + 1).fill(-1))
  dp[0][0] = 0
  for (let c = 1; c <= parts; c += 1) {
    for (let j = c; j <= n - (parts - c); j += 1) {
      for (let i = c - 1; i < j; i += 1) {
        if (!Number.isFinite(dp[c - 1][i])) continue
        const next = dp[c - 1][i] + cost(i, j)
        if (next < dp[c][j]) { dp[c][j] = next; cut[c][j] = i }
      }
    }
  }
  const bounds: number[] = [n]
  let end = n
  for (let c = parts; c >= 1; c -= 1) {
    end = cut[c][end]
    bounds.unshift(end)
  }
  const chapters: string[] = []
  for (let c = 0; c < parts; c += 1) {
    chapters.push(paras.slice(bounds[c], bounds[c + 1]).join('\n\n'))
  }
  return chapters
}

export function specMeta(item: RunSpec): RowMeta {
  return {
    key: item.key,
    label: item.label,
    group: item.group,
    source: 'new',
    ref: REF_LABEL[item.ref],
    engine: item.engine,
    chunkTarget: item.chunkTarget,
    speed: item.speed,
  }
}

export function historyMeta(item: HistorySpec): RowMeta {
  return {
    key: item.key,
    label: item.label,
    group: item.group,
    source: 'history',
    ref: item.ref,
    engine: item.engine,
    chunkTarget: item.chunkTarget,
    speed: item.speed,
    note: item.note,
  }
}

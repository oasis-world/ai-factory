/** Shared option labels + local persistence for the card 03 long-form controls. */

import { CHAPTER_TAKE_CHUNK, FULL_NARRATION_CHUNK, type PauseStyle } from './audioStudioTypes'
import { readJson, STORAGE_KEYS, writeJson } from './storage'
import type { StoryNarrationOptions } from './storyTypes'
import type { StudioWorkflow } from './voiceStudio'

export const CHUNK_OPTIONS = [
  { value: 100, label: '100 字 · 更快' },
  { value: 140, label: '140 字 · 均衡' },
  { value: 180, label: '180 字 · 连贯' },
  { value: CHAPTER_TAKE_CHUNK, label: '长段 · 按章一次（约1200字）' },
  { value: FULL_NARRATION_CHUNK, label: '完整 · 整篇一次生成' },
] as const

/** Listening pace target in spoken chars/second (master auto-tempos each segment onto it). */
export const TARGET_PACE_OPTIONS = [
  { value: 3.5, label: '3.5 字/秒 · 舒缓（≈210 字/分）' },
  { value: 4, label: '4.0 字/秒 · 文章旁白（≈240 字/分）' },
  { value: 4.5, label: '4.5 字/秒 · 明快（≈270 字/分）' },
] as const

export const PAUSE_STYLE_OPTIONS: ReadonlyArray<{ value: PauseStyle; label: string }> = [
  { value: 'natural', label: '停顿 · 自然' },
  { value: 'calm', label: '停顿 · 舒缓' },
  { value: 'brisk', label: '停顿 · 紧凑' },
]

export interface StoryNarrationSelection {
  enginePath: string
  chunkTarget: number
  targetPace: number
  pauseStyle: PauseStyle
}

const DEFAULT_SELECTION: StoryNarrationSelection = {
  enginePath: '', chunkTarget: 140, targetPace: 4, pauseStyle: 'natural',
}

export function chunkOptionLabel(value: number): string {
  return CHUNK_OPTIONS.find((item) => item.value === value)?.label ?? `${value} 字`
}

export function targetPaceLabel(value: number): string {
  return TARGET_PACE_OPTIONS.find((item) => item.value === value)?.label ?? `${value} 字/秒`
}

export function pauseStyleLabel(value: PauseStyle | undefined): string {
  return PAUSE_STYLE_OPTIONS.find((item) => item.value === value)?.label ?? '停顿 · 自然'
}

/** Short rhythm snapshot stored with each generated take: target pace + pause style. */
export function rhythmLabel(targetPace: number, pauseStyle: PauseStyle): string {
  return `${targetPace.toFixed(1)} 字/秒 · ${pauseStyleLabel(pauseStyle).replace('停顿 · ', '')}停顿`
}

export function engineOptionLabel(workflows: StudioWorkflow[], path: string): string {
  const item = workflows.find((workflow) => workflow.path === path) ?? workflows[0]
  return item ? `${item.engineLabel} · ${item.name}` : ''
}

/** Human-readable snapshot of all controls, stored with each generated take. */
export function narrationOptionsOf(
  workflows: StudioWorkflow[], selection: StoryNarrationSelection,
): StoryNarrationOptions {
  return {
    engineLabel: engineOptionLabel(workflows, selection.enginePath),
    chunkLabel: chunkOptionLabel(selection.chunkTarget),
    speedLabel: rhythmLabel(selection.targetPace, selection.pauseStyle),
  }
}

/** Legacy saved selections stored `speed`; map them onto the new target-pace model. */
function paceFromLegacySpeed(speed: unknown): number | undefined {
  if (typeof speed !== 'number') return undefined
  if (speed <= 0.8) return 3.5
  if (speed <= 0.9) return 4
  return 4.5
}

export function loadNarrationSelection(): StoryNarrationSelection {
  const raw = readJson<Partial<StoryNarrationSelection> & { speed?: unknown }>(
    STORAGE_KEYS.storyNarrationOptions, {},
  )
  const chunk = CHUNK_OPTIONS.find((item) => item.value === raw.chunkTarget)
  const pace = TARGET_PACE_OPTIONS.find((item) => item.value === raw.targetPace)?.value
    ?? paceFromLegacySpeed(raw.speed)
  const pause = PAUSE_STYLE_OPTIONS.find((item) => item.value === raw.pauseStyle)
  return {
    enginePath: typeof raw.enginePath === 'string' ? raw.enginePath : DEFAULT_SELECTION.enginePath,
    chunkTarget: chunk?.value ?? DEFAULT_SELECTION.chunkTarget,
    targetPace: pace ?? DEFAULT_SELECTION.targetPace,
    pauseStyle: pause?.value ?? DEFAULT_SELECTION.pauseStyle,
  }
}

export function saveNarrationSelection(selection: StoryNarrationSelection): void {
  writeJson(STORAGE_KEYS.storyNarrationOptions, selection)
}

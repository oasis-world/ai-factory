import type { ComicLogEntry } from './useComicLog'

type Operation = ComicLogEntry['operation']

const DEFAULT_BY_MODEL: Record<string, number> = {
  'qwen4:35b': 90000,
  'qwen3:8b': 18000,
  'qwen3:14b': 40000,
  'qwen3.8:latest': 70000,
  'hy4-flash': 20000,
}

const DEFAULT_BY_PROVIDER: Record<string, number> = {
  ollama: 25000,
  opencode: 20000,
}

/** Estimate the next call from recent successful calls of the same operation/model. */
export function estimateDuration(
  logs: ComicLogEntry[],
  operation: Operation,
  provider: string,
  model: string,
): number {
  const samples = logs
    .filter((entry) => entry.status === 'ok'
      && entry.operation === operation
      && entry.provider === provider
      && entry.model === model)
    .slice(0, 5)
  if (samples.length) {
    return Math.round(samples.reduce((sum, entry) => sum + entry.durationMs, 0) / samples.length)
  }
  const known = Object.entries(DEFAULT_BY_MODEL)
    .find(([name]) => model.includes(name))?.[1]
  return known ?? DEFAULT_BY_PROVIDER[provider] ?? 30000
}

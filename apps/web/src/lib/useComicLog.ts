import { useCallback, useState } from 'react'

const STORAGE_KEY = 'ai-factory-comic-log-v1'
const MAX_ENTRIES = 200

export interface ComicLogEntry {
  id: string
  at: number
  operation: 'outline-polish' | 's1-expand' | 's1-regenerate'
    | 's2-paginate' | 's2-regenerate' | 's3-prompts' | 's3-regenerate'
    | 's4-render' | 's4-regenerate' | 's4-enhance'
    | 's5-compose' | 's5-export'
  mode?: 'start' | 'continue'
  provider: string
  model: string
  durationMs: number
  promptTokens?: number
  completionTokens?: number
  totalTokens?: number
  inputChars: number
  outputChars: number
  status: 'ok' | 'error'
  error?: string
}

function loadLogs(): ComicLogEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? (parsed as ComicLogEntry[]) : []
  } catch {
    return []
  }
}

function saveLogs(logs: ComicLogEntry[]): void {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(logs)) } catch { /* ignore */ }
}

/** Local-only telemetry for every model call made by Comic Factory. */
export function useComicLog() {
  const [logs, setLogs] = useState<ComicLogEntry[]>(loadLogs)

  const add = useCallback((entry: Omit<ComicLogEntry, 'id' | 'at'>) => {
    const full: ComicLogEntry = {
      ...entry,
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      at: Date.now(),
    }
    setLogs((prev) => {
      const next = [full, ...prev].slice(0, MAX_ENTRIES)
      saveLogs(next)
      return next
    })
  }, [])

  const clear = useCallback(() => {
    setLogs([])
    saveLogs([])
  }, [])

  return { logs, add, clear }
}

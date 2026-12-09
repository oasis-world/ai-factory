import type { ComicProject } from './comicStore'
import type { ComicLogEntry } from './useComicLog'
import type { ComicScope, RunMeta } from './useComicRun'

export interface S4Base {
  projects: ComicProject[]
  update: (next: ComicProject[]) => void
  beginRun: (
    operation: ComicLogEntry['operation'], providerId: string,
    label: string, scope: ComicScope,
    meta?: RunMeta,
  ) => AbortSignal
  activeJobId: { current: string | null }
  setBusy: (value: boolean) => void
  setError: (message: string, scope: ComicScope) => void
  addLog: (entry: Omit<ComicLogEntry, 'id' | 'at'>) => void
  /** Abort the local polling; stopRender also stops the ComfyUI job. */
  stop: () => void
}

export interface RenderProgress {
  done: number
  total: number
  step?: number
  stepMax?: number
  stepNode?: string
}

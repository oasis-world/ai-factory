import { useCallback } from 'react'
import { createS2Engine } from '@comic'
import type { LLMProvider } from '@llm'
import {
  newId, novelText, layoutSlots, prunePrompts,
  type ComicPage, type ComicPanel, type ComicProject, type PanelShape,
} from './comicStore'
import type { ComicLogEntry } from './useComicLog'
import type { ComicScope, RunMeta } from './useComicRun'

function toMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

/** Primitives from useComicS1 that the S2 stage needs. */
export interface S2Base {
  projects: ComicProject[]
  update: (next: ComicProject[]) => void
  getProvider: () => LLMProvider
  model: string
  providerKind: 'local' | 'cloud'
  beginRun: (
    operation: ComicLogEntry['operation'], providerId: string,
    label: string, scope: ComicScope, meta?: RunMeta,
  ) => AbortSignal
  setBusy: (value: boolean) => void
  setError: (message: string, scope: ComicScope) => void
  stop: () => void
  addLog: (entry: Omit<ComicLogEntry, 'id' | 'at'>) => void
}

/** S2 orchestration: pagination, review gate and page-level operations. */
export function useComicS2(base: S2Base) {
  const {
    projects, update, getProvider, model, providerKind,
    beginRun, setBusy, setError, addLog,
  } = base
  const providerId = providerKind === 'cloud' ? 'opencode' : 'ollama'

  const runPages = useCallback(async (
    project: ComicProject,
    layout: string,
    operation: 's2-paginate' | 's2-regenerate',
    label: string,
  ) => {
    const pending = project.segments
      .map((segment, index) => segment.status === 'approved' ? null : index + 1)
      .filter((value): value is number => value !== null)
    if (pending.length) {
      setError('请先审核通过本页故事，再生成分页分格。', 'pages')
      return
    }
    const novel = novelText(project)
    if (!novel) {
      setError('还没有已通过的本页故事，请先创作并审核。', 'pages')
      return
    }
    let engine: ReturnType<typeof createS2Engine>
    try {
      engine = createS2Engine(getProvider())
    } catch (cause) {
      setError(toMessage(cause), 'pages')
      return
    }
    const signal = beginRun(operation, providerId, label, 'pages', {
      projectId: project.id, detail: JSON.stringify({ layout }),
    })
    const inputChars = novel.length
    try {
      const result = await engine.paginate({
        title: project.title, outline: project.pageIdea ?? '',
        novelText: novel, layout, signal,
      }, model)
      const version = operation === 's2-regenerate'
        ? Math.max(0, ...project.pages.map((page) => page.version)) + 1 : 1
      // Clamp to one page and force the chosen layout: local models often
      // ignore "exactly one page" and the requested panel count.
      const slots = layoutSlots(layout)
      const pages: ComicPage[] = result.pages.slice(0, 1).map((draft, index) => {
        const panels: ComicPanel[] = draft.panels.slice(0, slots).map((panel) => ({
          id: newId(), text: panel.text,
          note: panel.note, shape: panel.shape as PanelShape,
        }))
        while (panels.length < slots) {
          panels.push({ id: newId(), text: '', note: '（待补充画面）', shape: 'wide' })
        }
        return {
          id: newId(), index: index + 1, layout,
          panels, status: 'review', version, createdAt: Date.now(),
          model: result.model, provider: result.provider,
        }
      })
      update(projects.map((item) => item.id === project.id
        ? { ...item, pages, prompts: prunePrompts(pages, item.prompts) }
        : item))
      addLog({
        operation, provider: providerId, model, durationMs: result.durationMs,
        promptTokens: result.usage.promptTokens, completionTokens: result.usage.completionTokens,
        totalTokens: result.usage.totalTokens, inputChars,
        outputChars: JSON.stringify(result.pages).length, status: 'ok',
      })
    } catch (cause) {
      if (signal.aborted) return
      const message = toMessage(cause)
      setError(message, 'pages')
      addLog({
        operation, provider: providerId, model, durationMs: 0,
        inputChars, outputChars: 0, status: 'error', error: message,
      })
    } finally {
      setBusy(false)
    }
  }, [projects, update, getProvider, model, providerId, beginRun, setBusy, setError, addLog])

  const generatePages = useCallback((
    project: ComicProject, layout: string,
  ) => runPages(project, layout, 's2-paginate', '正在生成本页分格…'), [runPages])

  const regeneratePages = useCallback((
    project: ComicProject, layout: string,
  ) => runPages(project, layout, 's2-regenerate', '正在重新分格…'), [runPages])

  const patchPage = useCallback((projectId: string, pageId: string, patch: Partial<ComicPage>) => {
    update(projects.map((project) => project.id === projectId
      ? {
          ...project,
          pages: project.pages.map((page) => page.id === pageId ? { ...page, ...patch } : page),
        }
      : project))
  }, [projects, update])

  const approvePage = useCallback((projectId: string, pageId: string) => {
    patchPage(projectId, pageId, { status: 'approved' })
  }, [patchPage])

  const removePage = useCallback((projectId: string, pageId: string) => {
    update(projects.map((project) => project.id === projectId
      ? {
          ...project,
          pages: project.pages
            .filter((page) => page.id !== pageId)
            .map((page, index) => ({ ...page, index: index + 1 })),
        }
      : project))
  }, [projects, update])

  const editPanel = useCallback((
    projectId: string, pageId: string, panelId: string, patch: Partial<ComicPanel>,
  ) => {
    update(projects.map((project) => project.id === projectId
      ? {
          ...project,
          pages: project.pages.map((page) => page.id === pageId
            ? {
                ...page, status: 'review' as const, version: page.version + 1,
                panels: page.panels.map((panel) => panel.id === panelId ? { ...panel, ...patch } : panel),
              }
            : page),
          prompts: project.prompts.map((prompt) =>
            prompt.panelId === panelId ? { ...prompt, status: 'review' as const } : prompt),
        }
      : project))
  }, [projects, update])

  const setPageLayout = useCallback((projectId: string, pageId: string, layout: string) => {
    const slots = layoutSlots(layout)
    update(projects.map((project) => {
      if (project.id !== projectId) return project
      const pages = project.pages.map((page) => {
        if (page.id !== pageId) return page
        const panels: ComicPanel[] = [...page.panels]
        while (panels.length < slots) {
          panels.push({ id: newId(), text: '', note: '（待补充画面）', shape: 'wide' })
        }
        return {
          ...page, layout, panels: panels.slice(0, slots),
          status: 'review' as const, version: page.version + 1,
        }
      })
      return { ...project, pages, prompts: prunePrompts(pages, project.prompts) }
    }))
  }, [projects, update])

  return {
    generatePages, regeneratePages, approvePage, removePage, editPanel, setPageLayout,
  }
}

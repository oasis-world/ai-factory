import { useCallback, useState } from 'react'
import {
  loadProjects, newId, saveProjects, tailText,
  type ComicProject, type ComicSegment,
} from './comicStore'
import { useComicProvider } from './useComicProvider'
import { useComicLog } from './useComicLog'
import { useComicSegmentActions } from './useComicSegmentActions'
import { useComicRun, type ComicScope } from './useComicRun'
import { useComicS2 } from './useComicS2'
import { useComicS3 } from './useComicS3'
import { useComicS4 } from './useComicS4'

function toMessage(cause: unknown): string { return cause instanceof Error ? cause.message : String(cause) }
/** S1 orchestration: projects, segments, review gates and persistence. */
export function useComicS1() {
  const pm = useComicProvider()
  const logger = useComicLog()
  const { add: addLog, logs, clear: clearLogs } = logger
  const { provider: getProvider, model } = pm
  const [projects, setProjects] = useState<ComicProject[]>(loadProjects)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null)
  const [errors, setErrors] = useState<Partial<Record<ComicScope, string>>>({})
  // Only one error is shown at a time, in the card that triggered it.
  const setError = useCallback((message: string, scope: ComicScope) => setErrors(message ? { [scope]: message } : {}), [])
  const { runId, estimateMs, operationLabel, operation, beginRun, stop, makeEngine } = useComicRun({
    logs, getProvider, model, setBusy, setError,
  })

  const selected = projects.find((p) => p.id === selectedId) ?? projects[0] ?? null

  const update = useCallback((next: ComicProject[]) => { setProjects(next); saveProjects(next) }, [])

  const createProject = useCallback((title: string, outline: string, targetChars: number) => {
    const project: ComicProject = {
      id: newId(), title, outline, targetChars,
      createdAt: Date.now(), segments: [], pages: [], prompts: [], images: [],
    }
    update([project, ...projects])
    setSelectedId(project.id)
    setErrors({})
    return project.id
  }, [projects, update])

  const updateProject = useCallback((id: string, patch: Partial<ComicProject>) => {
    update(projects.map((p) => p.id === id ? { ...p, ...patch } : p))
  }, [projects, update])

  const deleteProject = useCallback((id: string) => {
    update(projects.filter((p) => p.id !== id))
    setSelectedId(null)
  }, [projects, update])

  const polishOutline = useCallback(async (project: ComicProject) => {
    const providerId = pm.providerKind === 'cloud' ? 'google' : 'ollama'
    const engine = makeEngine('outline')
    if (!engine) return
    const signal = beginRun('outline-polish', providerId, '正在润色大纲…', 'outline')
    const inputChars = project.title.length + project.outline.length
    try {
      const result = await engine.polishOutline(project.title, project.outline, model, signal)
      updateProject(project.id, { outline: result.text })
      addLog({
        operation: 'outline-polish', provider: providerId, model,
        durationMs: result.durationMs, promptTokens: result.usage.promptTokens,
        completionTokens: result.usage.completionTokens,
        totalTokens: result.usage.totalTokens,
        inputChars, outputChars: result.text.length, status: 'ok',
      })
    } catch (cause: unknown) {
      if (signal.aborted) return
      const message = toMessage(cause)
      setError(message, 'outline')
      addLog({
        operation: 'outline-polish', provider: providerId, model, durationMs: 0,
        inputChars, outputChars: 0, status: 'error', error: message,
      })
    } finally {
      setBusy(false)
    }
  }, [makeEngine, model, pm.providerKind, beginRun, updateProject, addLog, setError])

  const generate = useCallback(async (project: ComicProject, mode: 'start' | 'continue') => {
    const pending = project.segments
      .map((segment, index) => segment.status === 'approved' ? null : index + 1)
      .filter((value): value is number => value !== null)
    if (pending.length) {
      setError(`请先审核通过第 ${pending.join('、')} 段正文，再续写下一段。`, 'outline')
      return
    }
    const providerId = pm.providerKind === 'cloud' ? 'google' : 'ollama'
    const engine = makeEngine('outline')
    if (!engine) return
    const signal = beginRun('s1-expand', providerId, mode === 'start' ? '正在生成开篇正文…' : '正在续写正文…', 'outline')
    const inputChars = project.title.length + project.outline.length
    try {
      const result = await engine.expand({
        signal,
        title: project.title,
        outline: project.outline,
        mode,
        contextTail: tailText(project),
        targetChars: project.targetChars,
      }, model)
      const segment: ComicSegment = {
        id: newId(), text: result.text, status: 'review', version: 1,
        createdAt: Date.now(), model: result.model, provider: result.provider,
      }
      update(projects.map((p) => p.id === project.id
        ? { ...p, segments: [...p.segments, segment] }
        : p))
      addLog({
        operation: 's1-expand', mode, provider: providerId, model,
        durationMs: result.durationMs, promptTokens: result.usage.promptTokens,
        completionTokens: result.usage.completionTokens,
        totalTokens: result.usage.totalTokens,
        inputChars, outputChars: result.text.length, status: 'ok',
      })
    } catch (cause: unknown) {
      if (signal.aborted) return
      const message = toMessage(cause)
      setError(message, 'outline')
      addLog({
        operation: 's1-expand', mode, provider: providerId, model, durationMs: 0,
        inputChars, outputChars: 0, status: 'error', error: message,
      })
    } finally {
      setBusy(false)
    }
  }, [makeEngine, model, pm.providerKind, beginRun, projects, update, addLog, setError])

  const regenerateSegment = useCallback(async (project: ComicProject, segmentId: string) => {
    const index = project.segments.findIndex((s) => s.id === segmentId)
    if (index < 0) return
    const providerId = pm.providerKind === 'cloud' ? 'google' : 'ollama'
    const mode = index === 0 ? 'start' : 'continue'
    const engine = makeEngine('segments')
    if (!engine) return
    const signal = beginRun('s1-regenerate', providerId, '正在重新生成本段…', 'segments')
    setRegeneratingId(segmentId)
    const inputChars = project.title.length + project.outline.length
    try {
      const before = project.segments.slice(0, index)
        .filter((s) => s.status === 'approved')
        .map((s) => s.text).join('\n\n')
      const result = await engine.expand({
        signal,
        title: project.title,
        outline: project.outline,
        mode,
        contextTail: before.slice(-900),
        targetChars: project.targetChars,
      }, model)
      update(projects.map((p) => p.id === project.id
        ? {
            ...p,
            segments: p.segments.map((s) => s.id === segmentId
              ? {
                  ...s, text: result.text, version: s.version + 1,
                  status: 'review', model: result.model, provider: result.provider,
                }
              : s),
          }
        : p))
      addLog({
        operation: 's1-regenerate', mode, provider: providerId, model,
        durationMs: result.durationMs, promptTokens: result.usage.promptTokens,
        completionTokens: result.usage.completionTokens,
        totalTokens: result.usage.totalTokens,
        inputChars, outputChars: result.text.length, status: 'ok',
      })
    } catch (cause: unknown) {
      if (signal.aborted) return
      const message = toMessage(cause)
      setError(message, 'segments')
      addLog({
        operation: 's1-regenerate', mode, provider: providerId, model, durationMs: 0,
        inputChars, outputChars: 0, status: 'error', error: message,
      })
    } finally {
      setBusy(false)
      setRegeneratingId(null)
    }
  }, [makeEngine, model, pm.providerKind, beginRun, projects, update, addLog, setError])

  const { approveSegment, editSegment, removeSegment } = useComicSegmentActions(projects, update)

  const base = {
    projects, selected, setSelectedId, busy, regeneratingId, errors, providerError: pm.error,
    localModels: pm.localModels, localModel: pm.localModel, setLocalModel: pm.setLocalModel,
    providerKind: pm.providerKind, setProviderKind: pm.setProviderKind,
    cloud: pm.cloud, setCloud: pm.setCloud, refreshModels: pm.refreshModels,
    createProject, updateProject, deleteProject, polishOutline, generate, regenerateSegment,
    approveSegment, editSegment, removeSegment,
    logs, clearLogs, runId, estimateMs, operationLabel, operation,
    getProvider: pm.provider, setBusy, setError, addLog, beginRun, stop, model, update,
  }
  return { ...base, ...useComicS2(base), ...useComicS3(base), ...useComicS4(base) }
}

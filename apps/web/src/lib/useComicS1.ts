import { useCallback, useState } from 'react'
import { currentPageIndex, newId, type ComicProject, type ComicSegment } from './comicStore'
import { uploadApprovedStory } from './cloudComic'
import { manualPromptScaffold, singlePageFromStory } from './comicSinglePage'
import { useComicJobRecovery } from './useComicJobRecovery'
import { useComicJobResume } from './useComicJobResume'
import { useComicPageSwitch } from './useComicPageSwitch'
import { useComicProjects } from './useComicProjects'
import { useComicProvider } from './useComicProvider'
import { useComicLog, type ComicLogEntry } from './useComicLog'
import { useComicSegmentActions } from './useComicSegmentActions'
import { useComicRun, type ComicScope } from './useComicRun'
import { useComicS2 } from './useComicS2'
import { useComicS3 } from './useComicS3'
import { useComicS4 } from './useComicS4'
import { useComicExport } from './useComicExport'

function toMessage(cause: unknown): string { return cause instanceof Error ? cause.message : String(cause) }


/** S1 orchestration: one project = one comic page, with a single story to review. */
export function useComicS1() {
  const pm = useComicProvider()
  const logger = useComicLog()
  const { add: addLogRaw, logs, clear: clearLogs } = logger
  const { provider: getProvider, model } = pm
  const {
    projects, selectedId, setSelectedId, update,
    createProject: addProject, updateProject, deleteProject,
  } = useComicProjects()
  const [busy, setBusy] = useState(false)
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null)
  const [errors, setErrors] = useState<Partial<Record<ComicScope, string>>>({})
  // Only one error is shown at a time, in the card that triggered it.
  const setError = useCallback((message: string, scope: ComicScope) => setErrors(message ? { [scope]: message } : {}), [])
  const {
    runId, estimateMs, operationLabel, operation, beginRun, stop, makeEngine,
    finishJob, activeJobId,
  } = useComicRun({ logs, getProvider, model, setBusy, setError })
  // A logged outcome closes the persisted job; a reload before this point keeps
  // it on disk so the interrupted generation can be recovered.
  const addLog = useCallback((entry: Omit<ComicLogEntry, 'id' | 'at'>) => {
    addLogRaw(entry)
    finishJob()
  }, [addLogRaw, finishJob])

  // No implicit selection: the overview card only appears after an explicit click.
  const selected = projects.find((p) => p.id === selectedId) ?? null
  const { startNewPage, reopenPage, resumeDraft } = useComicPageSwitch(projects, update)

  const createProject = useCallback((title: string, outline: string) => {
    const id = addProject(title, outline)
    setErrors({})
    return id
  }, [addProject])

  const generate = useCallback(async (project: ComicProject) => {
    if (project.segments.length > 0) return
    const providerId = pm.providerKind === 'cloud' ? 'google' : 'ollama'
    const engine = makeEngine('story')
    if (!engine) return
    const signal = beginRun('s1-expand', providerId, '正在创作本页故事…', 'story', {
      projectId: project.id,
    })
    const idea = (project.pageIdea ?? '').trim()
    const inputChars = project.title.length + idea.length
    try {
      const result = await engine.expand({
        title: project.title.trim(), outline: idea, signal,
      }, model)
      const segment: ComicSegment = {
        id: newId(), text: result.text, status: 'review', version: 1,
        createdAt: Date.now(), model: result.model, provider: result.provider,
      }
      // Base on the passed project: it may already carry freshly saved title/idea.
      update(projects.map((p) => p.id === project.id
        ? { ...project, segments: [segment] }
        : p))
      addLog({
        operation: 's1-expand', provider: providerId, model,
        durationMs: result.durationMs, promptTokens: result.usage.promptTokens,
        completionTokens: result.usage.completionTokens,
        totalTokens: result.usage.totalTokens,
        inputChars, outputChars: result.text.length, status: 'ok',
      })
    } catch (cause: unknown) {
      if (signal.aborted) return
      const message = toMessage(cause)
      setError(message, 'story')
      addLog({
        operation: 's1-expand', provider: providerId, model, durationMs: 0,
        inputChars, outputChars: 0, status: 'error', error: message,
      })
    } finally {
      setBusy(false)
    }
  }, [makeEngine, model, pm.providerKind, beginRun, projects, update, addLog, setError])

  const regenerateStory = useCallback(async (project: ComicProject, segmentId: string) => {
    const index = project.segments.findIndex((s) => s.id === segmentId)
    if (index < 0) return
    const providerId = pm.providerKind === 'cloud' ? 'google' : 'ollama'
    const engine = makeEngine('story')
    if (!engine) return
    const signal = beginRun('s1-regenerate', providerId, '正在重写本页故事…', 'story', {
      projectId: project.id, detail: JSON.stringify({ segmentId }),
    })
    setRegeneratingId(segmentId)
    const idea = (project.pageIdea ?? '').trim()
    const inputChars = project.title.length + idea.length
    try {
      // For one page we rewrite the story from the idea, not from prior prose.
      const result = await engine.expand({
        title: project.title.trim(), outline: idea, signal,
      }, model)
      update(projects.map((p) => p.id === project.id
        ? {
            ...project,
            segments: project.segments.map((s) => s.id === segmentId
              ? {
                  ...s, text: result.text, version: s.version + 1,
                  status: 'review' as const, model: result.model, provider: result.provider,
                }
              : s),
          }
        : p))
      addLog({
        operation: 's1-regenerate', provider: providerId, model,
        durationMs: result.durationMs, promptTokens: result.usage.promptTokens,
        completionTokens: result.usage.completionTokens,
        totalTokens: result.usage.totalTokens,
        inputChars, outputChars: result.text.length, status: 'ok',
      })
    } catch (cause: unknown) {
      if (signal.aborted) return
      const message = toMessage(cause)
      setError(message, 'story')
      addLog({
        operation: 's1-regenerate', provider: providerId, model, durationMs: 0,
        inputChars, outputChars: 0, status: 'error', error: message,
      })
    } finally {
      setBusy(false)
      setRegeneratingId(null)
    }
  }, [makeEngine, model, pm.providerKind, beginRun, projects, update, addLog, setError])

  const { approveSegment, editSegment, removeSegment } = useComicSegmentActions(projects, update)

  // TEMP: story approval also creates the page card 04 used to produce. Keeping
  // both writes in one update avoids a half-approved story with no page.
  /** 小说玩法：故事一通过就上传云端（best effort，发布时还会以本地为准重写）。
   *  续写投稿项目不走这条：它不拥有目标漫画，通过审核也绝不能改原作的故事行。 */
  const uploadStory = useCallback((project: ComicProject, storyText: string) => {
    if (project.contributionFor) return
    void uploadApprovedStory(project, currentPageIndex(project), storyText)
      .catch(() => { /* 云端未配置/未建表时不打断创作，发布时会再次同步 */ })
  }, [])

  const approveStory = useCallback((projectId: string, segmentId: string) => {
    const project = projects.find((p) => p.id === projectId)
    if (!project) return
    const segments = project.segments.map((item) =>
      item.id === segmentId ? { ...item, status: 'approved' as const } : item)
    const pages = project.pages.length
      ? project.pages.map((p) => p.status === 'approved' ? p : { ...p, status: 'approved' as const })
      : [singlePageFromStory({ ...project, segments }, segmentId)]
    const next = projects.map((p) => p.id === projectId ? { ...p, segments, pages } : p)
    update(next)
    const updated = next.find((p) => p.id === projectId)
    const approved = updated?.segments.find((item) => item.id === segmentId)
    if (updated && approved) uploadStory(updated, approved.text)
  }, [projects, update, uploadStory])

  /** Card 03 shortcut: approve the story scaffold and open card 04 for hand-typed prompts. */
  const openManualPrompt = useCallback((projectId: string, ideaText?: string) => {
    const project = projects.find((p) => p.id === projectId)
    if (!project) return
    const scaffolded = manualPromptScaffold(project, ideaText)
    update(projects.map((p) => p.id === projectId ? scaffolded : p))
    // The scaffold approves an existing story silently; upload it like a normal approval.
    const approved = scaffolded.segments.find((item) =>
      item.status === 'approved' && item.text.trim())
    if (approved) uploadStory(scaffolded, approved.text)
  }, [projects, update, uploadStory])

  const base = {
    projects, selected, setSelectedId, busy, regeneratingId, errors, providerError: pm.error,
    localModels: pm.localModels, localModel: pm.localModel, setLocalModel: pm.setLocalModel,
    providerKind: pm.providerKind, setProviderKind: pm.setProviderKind,
    cloud: pm.cloud, setCloud: pm.setCloud, refreshModels: pm.refreshModels,
    createProject, startNewPage, reopenPage, resumeDraft,
    updateProject, deleteProject, generate, regenerateStory,
    approveSegment, approveStory, openManualPrompt, editSegment, removeSegment,
    logs, clearLogs, runId, estimateMs, operationLabel, operation,
    getProvider: pm.provider, setBusy, setError, addLog, beginRun, stop, model, update,
    activeJobId,
  }
  const s2 = useComicS2(base)
  const s3 = useComicS3(base)
  const s4 = useComicS4(base)
  const exporter = useComicExport(base)
  const recovery = useComicJobRecovery({ projects, update })

  const resumeJob = useComicJobResume({
    projects, setSelectedId, generate, regenerateStory, s2, s3, s4,
    dismissJob: recovery.dismissJob,
  })

  return {
    ...base, ...s2, ...s3, ...s4, ...exporter,
    pendingJobs: recovery.pendingJobs,
    recovering: recovery.recovering,
    dismissJob: recovery.dismissJob,
    resumeJob,
  }
}

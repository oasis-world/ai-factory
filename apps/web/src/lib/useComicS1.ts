import { useCallback, useEffect, useRef, useState } from 'react'
import { newId, type ComicProject, type ComicSegment } from './comicStore'
import { applyApprovedStory, applyRegeneratedSegment, invalidateSegmentDownstream } from './comicSinglePage'
import { useComicJobRecovery } from './useComicJobRecovery'
import { useComicJobResume } from './useComicJobResume'
import { useComicPageSwitch } from './useComicPageSwitch'
import { useComicProjects } from './useComicProjects'
import { useComicCloudRestore } from './useComicCloudRestore'
import { useComicProvider } from './useComicProvider'
import { useComicLog, type ComicLogEntry } from './useComicLog'
import { useComicSegmentActions } from './useComicSegmentActions'
import { useComicRun, type ComicScope } from './useComicRun'
import { useComicS2 } from './useComicS2'
import { useComicS3 } from './useComicS3'
import { useComicS4 } from './useComicS4'
import { useComicVideo } from './useComicVideo'
import { useComicVoice } from './useComicVoice'
import { useComicVoiceMux } from './useComicVoiceMux'
import { useVoiceRun } from './useVoiceRun'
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
  // Latest-state mirrors for async completions: a generation that finishes
  // must apply onto the newest projects (applying onto the click-time
  // snapshot would roll back page switches, draft set-asides and edits
  // made while it ran — i.e. touch pages other than the one being edited).
  const projectsRef = useRef(projects)
  useEffect(() => { projectsRef.current = projects }, [projects])
  const busyRef = useRef(busy)
  useEffect(() => { busyRef.current = busy }, [busy])
  const { startNewPage, reopenPage, resumeDraft } = useComicPageSwitch(
    projects, update, () => busyRef.current,
  )

  const createProject = useCallback((title: string, outline: string) => {
    const id = addProject(title, outline)
    setErrors({})
    return id
  }, [addProject])

  const generate = useCallback(async (project: ComicProject) => {
    if (project.segments.length > 0) return
    const providerId = pm.providerKind === 'cloud' ? 'opencode' : 'ollama'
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
      // Apply onto the latest state, never the click-time snapshot: only
      // this project's segments change, every page slot stays as-is.
      update(projectsRef.current.map((p) => p.id === project.id
        ? { ...p, segments: [segment] }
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
  }, [makeEngine, model, pm.providerKind, beginRun, update, addLog, setError])

  const regenerateStory = useCallback(async (project: ComicProject, segmentId: string) => {
    if (!project.segments.some((s) => s.id === segmentId)) return
    const providerId = pm.providerKind === 'cloud' ? 'opencode' : 'ollama'
    const engine = makeEngine('story')
    if (!engine) return
    const signal = beginRun('s1-regenerate', providerId, '正在重写本页故事…', 'story', {
      projectId: project.id, detail: JSON.stringify({ segmentId }),
    })
    setRegeneratingId(segmentId)
    // The story is about to be rewritten, so everything built from the old
    // text of THIS page is stale: clear only its downstream (which hides
    // card 04, since it unlocks on pageApproved) right away, not only
    // after the new text arrives. Other pages — active, draft or archived
    // — are never touched: invalidateSegmentDownstream scopes the clear
    // to the slot owning this segment.
    update(projectsRef.current.map((p) => p.id === project.id
      ? invalidateSegmentDownstream(p, segmentId)
      : p))
    const idea = (project.pageIdea ?? '').trim()
    const inputChars = project.title.length + idea.length
    try {
      // For one page we rewrite the story from the idea, not from prior prose.
      const result = await engine.expand({
        title: project.title.trim(), outline: idea, signal,
      }, model)
      // Apply onto the LATEST state (never the click-time snapshot, whose
      // spread used to roll back page switches made during generation):
      // the new text lands on the segment's owning page only, and that
      // page's downstream stays cleared.
      update(projectsRef.current.map((p) => p.id === project.id
        ? applyRegeneratedSegment(p, segmentId, result.text, result.model, result.provider)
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
  }, [makeEngine, model, pm.providerKind, beginRun, update, addLog, setError])

  const { approveSegment, editSegment, removeSegment } = useComicSegmentActions(projects, update)

  // TEMP: story approval also creates the page card 04 used to produce. Keeping
  // both writes in one update avoids a half-approved story with no page.
  // Approving also saves the textarea's current text in the same update
  // (a separate edit-then-approve pair would let the second update, built
  // from the pre-edit snapshot, overwrite the edit). The story stays local
  // only: nothing about this page reaches the cloud until the 05 card's
  // publish action uploads story, prompt data and image together.
  const approveStory = useCallback((projectId: string, segmentId: string, textOverride?: string) => {
    const project = projects.find((p) => p.id === projectId)
    if (!project) return
    const updated = applyApprovedStory(project, segmentId, textOverride)
    update(projects.map((p) => p.id === projectId ? updated : p))
  }, [projects, update])

  const base = {
    projects, selected, setSelectedId, busy, regeneratingId, errors, providerError: pm.error,
    localModels: pm.localModels, localModel: pm.localModel, setLocalModel: pm.setLocalModel,
    providerKind: pm.providerKind, setProviderKind: pm.setProviderKind,
    serverCloud: pm.serverCloud, autoSwitched: pm.autoSwitched,
    cloud: pm.cloud, setCloud: pm.setCloud, refreshModels: pm.refreshModels,
    createProject, startNewPage, reopenPage, resumeDraft,
    updateProject, deleteProject, generate, regenerateStory,
    approveSegment, approveStory, editSegment, removeSegment,
    logs, clearLogs, runId, estimateMs, operationLabel, operation,
    getProvider: pm.provider, setBusy, setError, addLog, beginRun, stop, model, update,
    activeJobId,
  }
  const s2 = useComicS2(base)
  const s3 = useComicS3(base)
  const s4 = useComicS4(base)
  const s6 = useComicVideo(base)
  const voiceRun = useVoiceRun(base)
  const s7 = {
    ...voiceRun,
    ...useComicVoice(base, voiceRun),
    ...useComicVoiceMux(base, voiceRun),
  }
  const exporter = useComicExport(base)
  const recovery = useComicJobRecovery({ projects, update })
  useComicCloudRestore(projects, selectedId, update)

  const resumeJob = useComicJobResume({
    projects, setSelectedId, generate, regenerateStory, s2, s3, s4, s6, s7,
    dismissJob: recovery.dismissJob,
  })

  return {
    ...base, ...s2, ...s3, ...s4, ...s6, ...s7, ...exporter,
    pendingJobs: recovery.pendingJobs,
    recovering: recovery.recovering,
    dismissJob: recovery.dismissJob,
    jobProgress: recovery.jobProgress,
    stopJob: recovery.stopJob,
    resumeJob,
  }
}

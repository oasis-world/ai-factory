import { useCallback, useState } from 'react'
import { composeEnglishPrompt, composeNegativePrompt } from '@prompt-engine'
import { createS3Engine, type S3PanelInput } from '@comic'
import type { ArtisticStyle } from '@prompt-types'
import { approvedPages, newId, type ComicPanelPrompt, type ComicProject } from './comicStore'
import type { S2Base } from './useComicS2'

export type S3Base = S2Base

export interface PromptProgress {
  done: number
  total: number
  /** Set when a single panel is regenerating, so the card owns its progress bar. */
  panelId?: string
}

function toMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

/** S3 orchestration: panel prompts, review gate and per-panel operations. */
export function useComicS3(base: S3Base) {
  const {
    projects, update, getProvider, model, providerKind,
    beginRun, setBusy, setError, addLog,
  } = base
  const providerId = providerKind === 'cloud' ? 'google' : 'ollama'
  const [progress, setProgress] = useState<PromptProgress | null>(null)

  const run = useCallback(async (
    project: ComicProject,
    panels: S3PanelInput[],
    operation: 's3-prompts' | 's3-regenerate',
    label: string,
    style: ArtisticStyle,
    panelId?: string,
  ) => {
    if (!panels.length) {
      setError('没有可生成提示词的分格。', 'prompts')
      return
    }
    let engine: ReturnType<typeof createS3Engine>
    try {
      engine = createS3Engine(getProvider())
    } catch (cause) {
      setError(toMessage(cause), 'prompts')
      return
    }
    const signal = beginRun(operation, providerId, label, 'prompts')
    // Claim the progress bar up front: for a single panel the per-panel
    // callback only fires when the call finishes, which would be too late.
    setProgress({ done: 0, total: panels.length, panelId })
    const inputChars = panels.reduce(
      (sum, panel) => sum + panel.text.length + panel.dialogue.length + panel.note.length, 0,
    )
    const versions = new Map(project.prompts.map((prompt) => [prompt.panelId, prompt.version]))
    try {
      const result = await engine.generate({
        title: project.title, outline: project.outline,
        panels, style, signal,
        onProgress: (done, total) => setProgress({ done, total, panelId }),
      }, model)
      // Use the original S2 dialogue verbatim — never trust the LLM to copy it back.
      const dialogues = new Map(panels.map((panel) => [panel.id, panel.dialogue.trim()]))
      const drafts: ComicPanelPrompt[] = result.prompts.map(({ panelId, prompt }) => {
        const dialogue = dialogues.get(panelId) ?? prompt.dialogue ?? ''
        const composed = { ...prompt, dialogue }
        return {
          id: newId(), panelId,
          subject: prompt.subject, composition: prompt.composition, style: prompt.style,
          lighting: prompt.lighting, colorPalette: prompt.colorPalette,
          details: prompt.details, dialogue,
          negativePrompt: composeNegativePrompt(composed),
          englishPrompt: composeEnglishPrompt(composed),
          status: 'review', version: (versions.get(panelId) ?? 0) + 1,
          createdAt: Date.now(), model: result.model, provider: result.provider,
        }
      })
      const byPanel = new Map(drafts.map((draft) => [draft.panelId, draft]))
      update(projects.map((item) => {
        if (item.id !== project.id) return item
        const known = new Set(item.prompts.map((prompt) => prompt.panelId))
        const prompts = item.prompts.map((prompt) => byPanel.get(prompt.panelId) ?? prompt)
        prompts.push(...drafts.filter((draft) => !known.has(draft.panelId)))
        return { ...item, prompts }
      }))
      addLog({
        operation, provider: providerId, model, durationMs: result.durationMs,
        promptTokens: result.usage.promptTokens, completionTokens: result.usage.completionTokens,
        totalTokens: result.usage.totalTokens, inputChars,
        outputChars: drafts.reduce((sum, draft) => sum + draft.englishPrompt.length, 0),
        status: 'ok',
      })
    } catch (cause) {
      if (signal.aborted) return
      const message = toMessage(cause)
      setError(message, 'prompts')
      addLog({
        operation, provider: providerId, model, durationMs: 0,
        inputChars, outputChars: 0, status: 'error', error: message,
      })
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }, [projects, update, getProvider, model, providerId, beginRun, setBusy, setError, addLog])

  const generatePrompts = useCallback((project: ComicProject, style: ArtisticStyle) => {
    const pending = project.pages.filter((page) => page.status !== 'approved').map((page) => page.index)
    if (pending.length) {
      setError(`请先审核通过第 ${pending.join('、')} 页，再生成分镜提示词。`, 'prompts')
      return
    }
    const pages = approvedPages(project)
    if (!pages.length) {
      setError('请先生成并审核通过分页分格（S2）。', 'prompts')
      return
    }
    const panels: S3PanelInput[] = pages.flatMap((page) => page.panels.map((panel, index) => ({
      id: panel.id, pageIndex: page.index, panelIndex: index + 1,
      text: panel.text, dialogue: panel.dialogue, note: panel.note, shape: panel.shape,
    })))
    void run(project, panels, 's3-prompts', '正在生成分镜提示词…', style)
  }, [run, setError])

  const regeneratePrompt = useCallback((
    project: ComicProject, panelId: string, style: ArtisticStyle,
  ) => {
    for (const page of approvedPages(project)) {
      const index = page.panels.findIndex((panel) => panel.id === panelId)
      if (index < 0) continue
      const panel = page.panels[index]
      void run(project, [{
        id: panel.id, pageIndex: page.index, panelIndex: index + 1,
        text: panel.text, dialogue: panel.dialogue, note: panel.note, shape: panel.shape,
      }], 's3-regenerate', '正在重新生成该格提示词…', style, panel.id)
      return
    }
    setError('该分格所在的页面尚未审核通过，无法重新生成。', 'prompts')
  }, [run, setError])

  const approvePrompt = useCallback((projectId: string, promptId: string) => {
    update(projects.map((project) => project.id === projectId
      ? {
          ...project,
          prompts: project.prompts.map((prompt) =>
            prompt.id === promptId ? { ...prompt, status: 'approved' as const } : prompt),
        }
      : project))
  }, [projects, update])

  const editPrompt = useCallback((
    projectId: string, promptId: string, patch: Partial<ComicPanelPrompt>,
  ) => {
    update(projects.map((project) => project.id === projectId
      ? {
          ...project,
          prompts: project.prompts.map((prompt) =>
            prompt.id === promptId ? { ...prompt, ...patch, status: 'review' as const } : prompt),
        }
      : project))
  }, [projects, update])

  return { progress, generatePrompts, regeneratePrompt, approvePrompt, editPrompt }
}

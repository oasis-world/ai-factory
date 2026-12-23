import { useCallback } from 'react'
import { createS3Engine } from '@comic'
import type { S3Base } from './useComicS3'
import { withSeriesNegative, withSeriesStyle } from './seriesStyle'

function toMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

/**
 * Rebuilds one panel's English fields from an edited Chinese description.
 * The Chinese text is kept verbatim; only the English side is regenerated and
 * stays the single source sent to the image workflow.
 */
export function useComicS3Translate(base: S3Base) {
  const {
    projects, update, getProvider, model, providerKind,
    beginRun, setBusy, setError, addLog,
  } = base
  const providerId = providerKind === 'cloud' ? 'opencode' : 'ollama'

  const regenerateEnglishFromChinese = useCallback((projectId: string, promptId: string) => {
    const project = projects.find((item) => item.id === projectId)
    const target = project?.prompts.find((item) => item.id === promptId)
    const chinese = target?.chinesePrompt?.trim()
    if (!project || !target || !chinese) {
      setError('该提示词没有中文版本，无法据此重新生成英文。', 'prompts')
      return
    }
    let engine: ReturnType<typeof createS3Engine>
    try {
      engine = createS3Engine(getProvider())
    } catch (cause) {
      setError(toMessage(cause), 'prompts')
      return
    }
    const style = project.style
    const signal = beginRun('s3-regenerate', providerId, '正在根据中文重新生成英文…', 'prompts', {
      projectId, detail: JSON.stringify({ promptId }),
    })
    void (async () => {
      try {
        const { prompt, usage, durationMs } = await engine.translate(
          chinese, style, model, signal,
        )
        update(projects.map((item) => item.id === projectId ? {
          ...item,
          prompts: item.prompts.map((entry) => entry.id === promptId ? {
            ...entry,
            subject: prompt.subject,
            composition: prompt.composition,
            style: prompt.style,
            styleId: prompt.styleId,
            lighting: prompt.lighting,
            colorPalette: prompt.colorPalette,
            details: prompt.details,
            chinesePrompt: prompt.chinesePrompt,
            negativePrompt: withSeriesNegative(prompt.negativePrompt, project.title),
            englishPrompt: withSeriesStyle(prompt.englishPrompt, project.title),
            status: 'review' as const,
            version: entry.version + 1,
            model: prompt.model,
            provider: prompt.provider,
          } : entry),
        } : item))
        addLog({
          operation: 's3-regenerate', provider: providerId, model, durationMs,
          promptTokens: usage.promptTokens, completionTokens: usage.completionTokens,
          totalTokens: usage.totalTokens, inputChars: chinese.length,
          outputChars: prompt.englishPrompt.length, status: 'ok',
        })
      } catch (cause) {
        if (signal.aborted) return
        const message = toMessage(cause)
        setError(message, 'prompts')
        addLog({
          operation: 's3-regenerate', provider: providerId, model, durationMs: 0,
          inputChars: chinese.length, outputChars: 0, status: 'error', error: message,
        })
      } finally {
        setBusy(false)
      }
    })()
  }, [projects, getProvider, model, providerId, beginRun, setBusy, setError, update, addLog])

  return { regenerateEnglishFromChinese }
}

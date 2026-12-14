import { composePagePrompt } from '@comic'
import { ANIMA_NEGATIVE } from '@prompt-engine'
import type { ImagePrompt } from '@prompt-types'
import { withSeriesNegative, withSeriesStyle } from './seriesStyle'
import type { ComicPanelPrompt, ComicProject } from './comicStore'

/** A prompt counts as filled when it carries any English text or structured scene fields. */
export function hasPromptText(prompt: ComicPanelPrompt): boolean {
  return [prompt.englishPrompt, prompt.subject, prompt.composition,
    prompt.lighting, prompt.colorPalette, ...prompt.details]
    .some((value) => value.trim())
}
import type { S4Base } from './comicRenderTypes'

/** Build the whole-page prompt shared by the local and cloud render paths. */
export function pagePromptOf(base: S4Base, project: ComicProject): string {
  const page = project.pages.find((item) => item.status === 'approved')
  if (!page) {
    // TEMP: card 04 is hidden; the page is created at story approval.
    base.setError('请先审核通过本页故事，自动生成本页分页。', 'images')
    return ''
  }
  const panelPrompts = page.panels.map((panel) =>
    project.prompts.find((prompt) =>
      prompt.panelId === panel.id && prompt.status === 'approved'))
  if (panelPrompts.some((prompt) => !prompt)) {
    base.setError('请先审核通过本页提示词。', 'images')
    return ''
  }
  // An approved-but-blank manual prompt must never render an empty scene.
  if (panelPrompts.some((prompt) => prompt && !hasPromptText(prompt))) {
    base.setError('已通过的提示词为空，请回提示词卡填写内容后重新通过。', 'images')
    return ''
  }
  const composed = composePagePrompt(
    panelPrompts as ImagePrompt[], page.layout,
    page.panels.map((panel) => panel.shape),
  )
  // An approved prompt reaches the workflow verbatim: the series lock was
  // already baked into englishPrompt at S3 polish time. Re-applying it here
  // (stripLegacyCores + insert) silently rewrote a hand-pasted prompt that
  // rendered correctly in ComfyUI directly (the Anima_00224 tail paragraph
  // was stripped as a "legacy core" and a generic block was spliced into
  // the middle), which changed the image beyond recognition. Only fall
  // back to the lock for structured-only prompts with no finished English.
  const hasFinishedEnglish = panelPrompts.every((prompt) => prompt?.englishPrompt?.trim())
  return hasFinishedEnglish ? composed : withSeriesStyle(composed, project.title)
}

/**
 * The negative prompt that must reach the image workflow for this page:
 * the approved panel's stored negative verbatim (already series-polished
 * at S3 time for generated prompts; hand-written negatives are the user's
 * own). Falls back to the series-polished shared Anima negative only when
 * the stored field is empty.
 */
export function pageNegativeOf(project: ComicProject): string {
  const page = project.pages.find((item) => item.status === 'approved')
  const panel = page?.panels[0]
  const stored = panel
    ? project.prompts.find((prompt) =>
        prompt.panelId === panel.id && prompt.status === 'approved')?.negativePrompt?.trim()
    : ''
  return stored || withSeriesNegative(ANIMA_NEGATIVE, project.title)
}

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
  return withSeriesStyle(composePagePrompt(
    panelPrompts as ImagePrompt[], page.layout,
    page.panels.map((panel) => panel.shape),
  ), project.title)
}

/**
 * The negative prompt that must reach the image workflow for this page:
 * the approved panel's stored negative (already series-polished at S3
 * time), re-checked here so hand-written prompts also carry the series
 * negative core. Falls back to the shared Anima negative when the stored
 * field is empty.
 */
export function pageNegativeOf(project: ComicProject): string {
  const page = project.pages.find((item) => item.status === 'approved')
  const panel = page?.panels[0]
  const stored = panel
    ? project.prompts.find((prompt) =>
        prompt.panelId === panel.id && prompt.status === 'approved')?.negativePrompt?.trim()
    : ''
  return withSeriesNegative(stored || ANIMA_NEGATIVE, project.title)
}

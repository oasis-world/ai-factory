import { useState } from 'react'
import { cleanArticleText, cleanSpokenNarration, isCompleteNarration } from './storyArticle'
import type { StoryMode } from './storyTypes'
import type { StorySourceState } from './useStorySource'

interface NarrationState {
  epoch: number
  text: string
  dirty: boolean
  analysis: string
}

/**
 * Narration text for voiceover: starts from the article body (full in book mode),
 * upgrades to the AI-refined narration unless the user edited it, and makes sure
 * 图文版 keeps the complete article instead of a short summary.
 */
export function useStoryNarration(
  source: StorySourceState,
  initialText?: string,
  mode: StoryMode = 'video',
) {
  const cleaned = cleanArticleText(source.page?.text ?? '')
  const body = cleaned || source.page?.text || ''
  const initialBody = mode === 'book' ? body : body.slice(0, 1500)
  const [state, setState] = useState<NarrationState>(() => {
    const hasInitial = typeof initialText === 'string'
    const analysisText = source.analysis?.narration ?? ''
    return {
      epoch: source.epoch,
      text: hasInitial ? initialText : initialBody,
      dirty: hasInitial && initialText !== analysisText,
      analysis: analysisText,
    }
  })
  const analysisText = source.analysis?.narration ?? ''

  if (state.epoch !== source.epoch) {
    setState({ epoch: source.epoch, text: initialBody, dirty: false, analysis: '' })
  } else if (!state.dirty && analysisText && state.analysis !== analysisText) {
    setState({ ...state, text: analysisText, analysis: analysisText })
  } else if (!state.dirty && mode === 'book' && cleaned
    && source.analysis?.analyzeMode !== 'original') {
    // Strip visual numbering / promos and restore full core text for older saves.
    const spoken = cleanSpokenNarration(state.text)
    const next = isCompleteNarration(spoken, cleaned) ? spoken : cleaned
    if (next !== state.text) setState({ ...state, text: next })
  }

  return { text: state.text, setText: (text: string) => setState((prev) => ({ ...prev, text, dirty: true })) }
}

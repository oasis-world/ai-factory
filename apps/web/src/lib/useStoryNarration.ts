import { useState } from 'react'
import type { StorySourceState } from './useStorySource'

interface NarrationState {
  epoch: number
  text: string
  dirty: boolean
  analysis: string
}

/**
 * Narration text for step 04: starts from a restored edit, else raw page text,
 * and upgrades to the AI-refined narration once it arrives (unless edited).
 */
export function useStoryNarration(source: StorySourceState, initialText?: string) {
  const [state, setState] = useState<NarrationState>(() => {
    const hasInitial = typeof initialText === 'string'
    const analysisText = source.analysis?.narration ?? ''
    return {
      epoch: source.epoch,
      text: hasInitial ? initialText : (source.page?.text.slice(0, 1500) ?? ''),
      dirty: hasInitial && initialText !== analysisText,
      analysis: analysisText,
    }
  })
  const analysisText = source.analysis?.narration ?? ''

  if (state.epoch !== source.epoch) {
    setState({
      epoch: source.epoch,
      text: source.page?.text.slice(0, 1500) ?? '',
      dirty: false,
      analysis: '',
    })
  } else if (!state.dirty && analysisText && state.analysis !== analysisText) {
    setState({ ...state, text: analysisText, analysis: analysisText })
  }

  const setText = (text: string) => setState((prev) => ({ ...prev, text, dirty: true }))
  return { text: state.text, setText }
}

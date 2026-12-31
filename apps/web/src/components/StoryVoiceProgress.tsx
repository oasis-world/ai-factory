import type { StoryVoiceState } from '../lib/useStoryVoice'
import { StoryProgressBar } from './StoryProgressBar'

interface Props {
  voice: StoryVoiceState
  languageLabel?: string
}

/** Visible loading/progress state for a running long-form voice job. */
export function StoryVoiceProgress({ voice, languageLabel }: Props) {
  if (!voice.busy) return null
  const label = voice.phase === 'translating'
    ? `正在把旁白翻译成${languageLabel ?? '所选语种'}…`
    : voice.progress?.stage
      ? `${voice.progress.stage}${voice.progress.total > 1
        ? `（${Math.min(voice.progress.done + 1, voice.progress.total)}/${voice.progress.total}）`
        : ''}`
      : '正在合成配音…'
  return <StoryProgressBar label={label} progress={voice.progress} onStop={voice.stop} />
}

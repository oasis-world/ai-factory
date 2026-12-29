import type { StoryVoiceState } from '../lib/useStoryVoice'
import { StoryProgressBar } from './StoryProgressBar'

interface Props {
  voice: StoryVoiceState
  languageLabel?: string
}

/** Visible loading/progress state for a running voice job, restored after refresh. */
export function StoryVoiceProgress({ voice, languageLabel }: Props) {
  if (!voice.busy) return null
  const label = voice.phase === 'translating'
    ? `正在把旁白翻译成${languageLabel ?? '所选语种'}…`
    : voice.phase === 'cues' ? '正在按内容设计每句语气…'
      : voice.progress?.stage
        ? `${voice.progress.stage}${voice.progress.total > 1 ? `（${Math.min(voice.progress.done + 1, voice.progress.total)}/${voice.progress.total}）` : ''}`
        : voice.progress && voice.progress.total > 1
          ? `正在情感朗读（${Math.min(voice.progress.done + 1, voice.progress.total)}/${voice.progress.total} 段）…`
          : `正在合成${languageLabel ?? ''}配音…`
  return <StoryProgressBar label={label} progress={voice.progress} onStop={voice.stop} />
}

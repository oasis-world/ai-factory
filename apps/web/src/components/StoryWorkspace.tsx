import { useEffect, useMemo, type ReactNode } from 'react'
import { useImageEditWorkflows } from '../lib/useImageEditWorkflows'
import { useStoryImages } from '../lib/useStoryImages'
import { useStoryMux } from '../lib/useStoryMux'
import { useStoryNarration } from '../lib/useStoryNarration'
import { useStorySource } from '../lib/useStorySource'
import { useStoryVideo } from '../lib/useStoryVideo'
import { useStoryVoice } from '../lib/useStoryVoice'
import type { StoryProjectRecord, StoryWorkspaceSnapshot } from '../lib/storyStore'
import type { ProviderState } from '../lib/useComicProvider'
import { StoryFinalSection } from './StoryFinalSection'
import { StoryHeader } from './StoryHeader'
import { StoryImagesSection } from './StoryImagesSection'
import { StorySourceCard } from './StorySourceCard'
import { StoryVideoSection } from './StoryVideoSection'
import { StoryVoiceSection } from './StoryVoiceSection'

interface Props {
  provider: ProviderState
  initial: StoryProjectRecord | null
  onSave: (snapshot: StoryWorkspaceSnapshot) => void
  onPageLoaded: (loaded: boolean) => void
  autoFocusUrl?: boolean
  recent?: ReactNode
}

/** One story workspace session: steps 01–05 plus auto-saving to localStorage. */
export function StoryWorkspace({
  provider, initial, onSave, onPageLoaded, autoFocusUrl = false, recent,
}: Props) {
  const source = useStorySource(
    provider.provider,
    provider.model,
    initial ? { page: initial.page, analysis: initial.analysis } : undefined,
  )
  const imageEdit = useImageEditWorkflows()
  const images = useStoryImages(
    imageEdit,
    source.analysis,
    source.epoch,
    initial ? { results: initial.styleResults, activeId: initial.activeStyleId } : undefined,
  )
  const video = useStoryVideo(
    initial ? { clips: initial.videoClips, activeId: initial.activeVideoId } : undefined,
  )
  const mux = useStoryMux(initial ? { finalClip: initial.finalClip } : undefined)
  const narration = useStoryNarration(source, initial?.narration)
  const voice = useStoryVoice(
    initial ? { clips: initial.voiceClips, activeId: initial.activeVoiceId } : undefined,
    { pageUrl: source.page?.url ?? '', narration: narration.text },
  )

  const online = !!imageEdit.status || !!video.status || !!voice.status
  const refreshing = imageEdit.loading || video.loading || voice.loadingWorkflows
  const modelLabel = provider.providerKind === 'cloud'
    ? (provider.cloud.model || 'Hy4 flash')
    : (provider.localModel || '本地模型')
  const hasPage = Boolean(source.page)

  useEffect(() => {
    onPageLoaded(hasPage)
  }, [hasPage, onPageLoaded])

  const refreshAll = () => {
    void imageEdit.refresh()
    void video.refresh()
    void voice.refresh()
  }

  const snapshot = useMemo<StoryWorkspaceSnapshot | null>(() => {
    if (!source.page || !source.analysis) return null
    return {
      page: source.page,
      analysis: source.analysis,
      narration: narration.text,
      styleResults: images.results,
      activeStyleId: images.active?.id ?? '',
      videoClips: video.clips,
      activeVideoId: video.activeClip?.id ?? '',
      voiceClips: voice.clips,
      activeVoiceId: voice.activeClip?.id ?? '',
      finalClip: mux.finalClip,
    }
  }, [
    source.page, source.analysis, narration.text,
    images.results, images.active, video.clips, video.activeClip,
    voice.clips, voice.activeClip, mux.finalClip,
  ])

  useEffect(() => {
    if (snapshot) onSave(snapshot)
  }, [snapshot, onSave])

  return (
    <>
      <StoryHeader
        provider={provider}
        online={online}
        refreshing={refreshing}
        onRefresh={refreshAll}
      />
      <div className="story-grid">
        {recent}
        <StorySourceCard
          source={source}
          modelLabel={modelLabel}
          autoFocusUrl={autoFocusUrl}
          hideSourceControls={Boolean(initial)}
        />

        {source.page && (
          <>
            <StoryImagesSection source={source} imageEdit={imageEdit} images={images} />
            <StoryVideoSection images={images} video={video} />
            <StoryVoiceSection
              voice={voice}
              narration={narration.text}
              onNarration={narration.setText}
            />
            <StoryFinalSection video={video} voice={voice} mux={mux} online={online} />
            <p className="story-foot-note">
              流程：网页提炼 → 图片风格化（图生图）→ 视频生成（图生视频）→ 文字配音（TTS）→ 音视频合并。
              所有生成均在本地 ComfyUI 中完成，模型调用可切换本地 Ollama 或云端 OpenCode。
            </p>
          </>
        )}
      </div>
    </>
  )
}

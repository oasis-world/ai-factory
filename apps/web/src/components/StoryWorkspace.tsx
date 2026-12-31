import { useEffect, useMemo, type ReactNode } from 'react'
import { saveAnalyzedPage } from '../lib/storyStore'
import { ensureStoryDraft, saveExtractedStoryPage } from '../lib/storyDrafts'
import { useComfyWorkflows } from '../lib/useComfyWorkflows'
import { useImageEditWorkflows } from '../lib/useImageEditWorkflows'
import { useStoryCover } from '../lib/useStoryCover'
import { useStoryImages } from '../lib/useStoryImages'
import { useStoryMux } from '../lib/useStoryMux'
import { useStoryNarration } from '../lib/useStoryNarration'
import { useStorySource } from '../lib/useStorySource'
import { useStoryVideo } from '../lib/useStoryVideo'
import { useStoryVoice } from '../lib/useStoryVoice'
import type { StoryProjectRecord, StoryWorkspaceSnapshot } from '../lib/storyStore'
import type { StoryMode } from '../lib/storyTypes'
import type { ProviderState } from '../lib/useComicProvider'
import { StoryBookCard } from './StoryBookCard'
import { StoryCoverCard } from './StoryCoverCard'
import { StoryFinalSection } from './StoryFinalSection'
import { StoryHeader } from './StoryHeader'
import { StoryImagesSection } from './StoryImagesSection'
import { StorySourceCard } from './StorySourceCard'
import { StoryVideoSection } from './StoryVideoSection'
import { StoryVoiceSection } from './StoryVoiceSection'

interface Props {
  provider: ProviderState
  initial: StoryProjectRecord | null
  mode: StoryMode
  onMode: (mode: StoryMode) => void
  onSave: (snapshot: StoryWorkspaceSnapshot) => void
  onPageLoaded: (loaded: boolean) => void
  onCoverReady?: (ready: boolean) => void
  onGoVoiceStudio?: () => void
  autoFocusUrl?: boolean
  recent?: ReactNode
}

/** One story workspace session: video or rising-text storybook flow + localStorage. */
export function StoryWorkspace({
  provider, initial, mode, onMode, onSave, onPageLoaded, onCoverReady, onGoVoiceStudio,
  autoFocusUrl = false, recent,
}: Props) {
  const source = useStorySource(
    provider.provider,
    provider.model,
    initial
      ? { page: initial.page, analysis: initial.analysis, analyzeMode: initial.analyzeMode }
      : undefined,
    mode,
    (page, analysis) => saveAnalyzedPage(page, analysis, mode, analysis.analyzeMode ?? 'verbatim'),
    (url, analyzeMode) => ensureStoryDraft(url, mode, analyzeMode),
    (page, analyzeMode, previousId) => saveExtractedStoryPage(page, mode, analyzeMode, previousId),
  )
  const t2i = useComfyWorkflows()
  const articleId = source.page?.url || initial?.id || ''
  const bookCover = useStoryCover(t2i, articleId, source.epoch, initial?.coverImage ?? null)
  const imageEdit = useImageEditWorkflows()
  const images = useStoryImages(
    imageEdit,
    source.analysis,
    source.epoch,
    articleId,
    initial ? { results: initial.styleResults, activeId: initial.activeStyleId } : undefined,
  )
  const video = useStoryVideo(
    articleId,
    initial ? { clips: initial.videoClips, activeId: initial.activeVideoId } : undefined,
  )
  const mux = useStoryMux(articleId, initial ? { finalClip: initial.finalClip } : undefined)
  const narration = useStoryNarration(source, initial?.narration, mode)
  const voice = useStoryVoice(
    articleId,
    { getProvider: provider.provider, model: provider.model },
    initial ? { clips: initial.voiceClips, activeId: initial.activeVoiceId } : undefined,
  )

  const online = !!t2i.status || !!imageEdit.status || !!video.status || !!voice.status
  const refreshing = t2i.loading || imageEdit.loading || video.loading || voice.loadingWorkflows
  const modelLabel = provider.providerKind === 'cloud'
    ? (provider.cloud.model || 'Hy4 flash')
    : (provider.localModel || '本地模型')
  const hasPage = Boolean(source.page)

  useEffect(() => {
    onPageLoaded(hasPage)
  }, [hasPage, onPageLoaded])

  const hasCover = Boolean(bookCover.cover)
  useEffect(() => {
    onCoverReady?.(hasCover)
  }, [hasCover, onCoverReady])

  const refreshAll = () => {
    void t2i.refresh()
    void imageEdit.refresh()
    void video.refresh()
    void voice.refresh()
  }

  const snapshot = useMemo<StoryWorkspaceSnapshot | null>(() => {
    if (!source.page || !source.analysis) return null
    return {
      page: source.page,
      analysis: source.analysis,
      mode,
      analyzeMode: source.analyzeMode,
      narration: narration.text,
      coverImage: bookCover.cover ?? initial?.coverImage ?? null,
      styleResults: images.results,
      activeStyleId: images.active?.id ?? '',
      videoClips: video.clips,
      activeVideoId: video.activeClip?.id ?? '',
      voiceClips: voice.clips,
      activeVoiceId: voice.activeClip?.id ?? '',
      finalClip: mux.finalClip,
    }
  }, [
    source.page, source.analysis, mode, source.analyzeMode, narration.text,
    bookCover.cover, initial?.coverImage,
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
          mode={mode}
          onMode={onMode}
          autoFocusUrl={autoFocusUrl}
          hideSourceControls={Boolean(initial)}
        />

        {source.page && mode === 'book' && (
          <>
            <StoryCoverCard
              t2i={t2i}
              cover={bookCover}
              title={source.analysis?.title || source.page.title}
              summary={source.analysis?.summary || ''}
              keywords={source.analysis?.keywords || []}
              llm={{ getProvider: provider.provider, model: provider.model }}
              onRefresh={() => void t2i.refresh()}
            />
            {hasCover && (
              <StoryBookCard
                title={source.analysis?.title || source.page.title}
                url={source.page.url}
                siteName={source.page.siteName || ''}
                narration={narration.text}
                onNarration={narration.setText}
                voice={voice}
                provider={provider}
                cover={bookCover.cover}
                onGoVoiceStudio={onGoVoiceStudio}
              />
            )}
            <p className="story-foot-note">
              图文版流程：AI 按「保留原文 / 原创讲解」解析 → 画面构思与封面 → 我的音色配音 → 上下滑动刷有声故事书或下载单文件 .html。
              所有生成均在本地 ComfyUI 中完成，模型调用可切换本地 Ollama 或云端 OpenCode。
            </p>
          </>
        )}

        {source.page && mode === 'video' && (
          <>
            <StoryImagesSection source={source} imageEdit={imageEdit} images={images} />
            <StoryVideoSection images={images} video={video} />
            <StoryVoiceSection
              voice={voice}
              narration={narration.text}
              onNarration={narration.setText}
              llm={{ getProvider: provider.provider, model: provider.model }}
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

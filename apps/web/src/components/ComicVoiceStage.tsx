import type { useComicS1 } from '../lib/useComicS1'
import { isActiveVoiceJob } from '../lib/comicJobs'
import { latestVideo } from '../lib/comicVideos'
import { latestVoiceover } from '../lib/comicVoiceovers'
import { ComicVoice } from './ComicVoice'
import { PipelineCard } from './PipelineCard'

interface Props {
  s1: ReturnType<typeof useComicS1>
  cardId: string
  expanded: boolean
  onToggle: () => void
}

/** S7 card: text-to-speech voiceover, muxed into the card-06 video. */
export function ComicVoiceStage({ s1, cardId, expanded, onToggle }: Props) {
  const selected = s1.selected
  const page = selected?.pages.find((item) => item.status === 'approved')
  const video = selected && page ? latestVideo(selected, page.id) : undefined
  const voiceover = selected && page ? latestVoiceover(selected, page.id) : undefined
  // Rebuild card-07 progress after a reload from the persisted ComfyUI job
  // (same mechanism as card 06); once the result is adopted the job promptId
  // matches the saved output and the recovered bar disappears.
  const recoveredJob = selected
    ? s1.pendingJobs.find((job) => job.projectId === selected.id && isActiveVoiceJob(job)
      && (job.operation === 's7-mux'
        ? job.promptId !== video?.promptId
        : job.promptId !== voiceover?.promptId))
    : undefined
  const recovered = Boolean(recoveredJob && !s1.voiceRendering)
  const stepProgress = recoveredJob?.promptId ? s1.jobProgress[recoveredJob.promptId] : undefined
  const progress = s1.voiceRendering
    ? s1.voiceProgress
    : recovered ? { done: 0, total: 1, ...stepProgress } : null
  const rendering = s1.voiceRendering || recovered
  const busyKind = s1.voiceRendering
    ? s1.voiceBusyKind
    : recovered && recoveredJob
      ? (recoveredJob.operation === 's7-mux' ? 'mux' : 'voice')
      : null
  const operationLabel = s1.voiceRendering
    ? s1.operationLabel
    : (recoveredJob?.label ?? '生成配音中…')
  const onStop = recovered && recoveredJob
    ? () => s1.stopJob(recoveredJob.id)
    : s1.stopVoice
  const merged = !!(video && voiceover && video.voiceoverId === voiceover.id)
  const hint = merged
    ? '配音已合并到第 06 卡视频'
    : voiceover
      ? `已生成配音 · ${voiceover.voiceLabel}`
      : '文字生成配音 · 再合并进第 06 卡视频'

  return (
    <PipelineCard
      cardId={cardId}
      step={7}
      title="配音"
      hint={hint}
      expanded={expanded}
      onToggle={onToggle}
    >
      {selected ? (
        <ComicVoice
          key={`${selected.id}:${page?.id ?? ''}`}
          project={selected}
          voiceover={voiceover}
          video={video}
          workflows={s1.ttsWorkflows}
          busy={s1.busy}
          error={s1.errors.voice ?? ''}
          progress={progress}
          rendering={rendering}
          busyKind={busyKind}
          operationLabel={operationLabel}
          onStop={onStop}
          onRender={(options) => s1.renderVoice(selected, options)}
          onMux={() => s1.muxVoiceover(selected)}
        />
      ) : (
        <p className="pipeline-placeholder">请先在第 1 步创建或选择一个漫画项目。</p>
      )}
    </PipelineCard>
  )
}

import type { useComicS1 } from '../lib/useComicS1'
import { isActiveVideoJob } from '../lib/comicJobs'
import { approvedPageRender } from '../lib/comicStore'
import { latestVideo } from '../lib/comicVideos'
import { ComicVideo } from './ComicVideo'
import { PipelineCard } from './PipelineCard'

interface Props {
  s1: ReturnType<typeof useComicS1>
  cardId: string
  expanded: boolean
  onToggle: () => void
}

/** S6 card: image-to-video from the approved card-05 page image. */
export function ComicVideoStage({ s1, cardId, expanded, onToggle }: Props) {
  const selected = s1.selected
  const page = selected?.pages.find((item) => item.status === 'approved')
  const source = selected && page ? approvedPageRender(selected, page) : undefined
  const video = selected && page ? latestVideo(selected, page.id) : undefined
  // After a page reload the local render loop is gone, but its persisted
  // ComfyUI job may still be running. Rebuild the progress bar from that job
  // and its websocket sampling progress until recovery adopts the result.
  const recoveredJob = selected
    ? s1.pendingJobs.find((job) => job.projectId === selected.id
      && isActiveVideoJob(job) && job.promptId !== video?.promptId)
    : undefined
  const recovered = Boolean(
    recoveredJob && !s1.videoRendering && recoveredJob.promptId !== video?.promptId,
  )
  const stepProgress = recoveredJob?.promptId ? s1.jobProgress[recoveredJob.promptId] : undefined
  const progress = s1.videoRendering
    ? s1.videoProgress
    : recovered ? { done: 0, total: 1, ...stepProgress } : null
  const rendering = s1.videoRendering || recovered
  const operationLabel = s1.videoRendering
    ? s1.operationLabel
    : (recoveredJob?.label ?? '生成视频中…')
  const onStop = recovered && recoveredJob
    ? () => s1.stopJob(recoveredJob.id)
    : s1.stopVideo
  const hint = video
    ? `已用 ${video.workflowName} 生成 · 参考第 05 卡整页图`
    : '以第 05 卡整页图为首帧 · 本地 ComfyUI 图生视频'

  return (
    <PipelineCard
      cardId={cardId}
      step={6}
      title="生成视频"
      hint={hint}
      expanded={expanded}
      onToggle={onToggle}
    >
      {selected ? (
        <ComicVideo
          key={`${selected.id}:${page?.id ?? ''}:${source?.id ?? ''}`}
          project={selected}
          source={source}
          video={video}
          workflows={s1.videoWorkflows}
          busy={s1.busy}
          error={s1.errors.video ?? ''}
          progress={progress}
          rendering={rendering}
          operationLabel={operationLabel}
          onStop={onStop}
          onRender={(prompt, settings) => s1.renderVideo(selected, prompt, settings)}
          onUploadLocal={(file) => s1.uploadLocalVideo(selected, file)}
          uploadingLocal={s1.uploadingLocalVideo}
          onUploadReference={(file) => s1.uploadReferenceImage(selected, file)}
          uploadingReference={s1.uploadingReference}
        />
      ) : (
        <p className="pipeline-placeholder">请先在第 1 步创建或选择一个漫画项目。</p>
      )}
    </PipelineCard>
  )
}

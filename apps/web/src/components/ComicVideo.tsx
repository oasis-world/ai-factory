import { useState } from 'react'
import { imageUrl } from '../lib/comfyClient'
import type { VideoSettings } from '../lib/comfyVideoSettings'
import { useVideoSizeSettings } from '../lib/useVideoSizeSettings'
import { getCachedImage } from '../lib/imageCache'
import type {
  ComicProject, ComicRenderImage,
} from '../lib/comicStore'
import type { ComicVideo as ComicVideoRecord } from '../lib/comicVideoTypes'
import type { RenderProgress as ProgressState } from '../lib/useComicS4'
import type { ComfyVideoWorkflows } from '../lib/useComfyVideoWorkflows'
import { referenceKeyOf, videoReferenceOf } from '../lib/comicVideos'
import { Icon } from './Icon'
import { ComicVideoPlayer } from './ComicVideoPlayer'
import { ComicVideoSettings } from './ComicVideoSettings'
import { LocalImageUploadButton } from './LocalImageUploadButton'
import { RenderProgress } from './RenderProgress'
import '../styles/comic-render.css'
import '../styles/comic-video.css'

interface Props {
  project: ComicProject
  /** Approved card-05 render used as the first-frame reference. */
  source: ComicRenderImage | undefined
  video: ComicVideoRecord | undefined
  workflows: ComfyVideoWorkflows
  busy: boolean
  error: string
  progress: ProgressState | null
  rendering: boolean
  operationLabel: string
  onStop: () => void
  onRender: (motionPrompt: string, settings: VideoSettings) => void
  onUploadLocal: (file: File) => void
  uploadingLocal: boolean
  onUploadReference: (file: File) => void
  uploadingReference: boolean
}

/** 06 card body: top split (reference+size | prompt+generate), video below. */
export function ComicVideo({
  project, source, video, workflows, busy, error, progress, rendering,
  operationLabel, onStop, onRender, onUploadLocal, uploadingLocal,
  onUploadReference, uploadingReference,
}: Props) {
  const page = project.pages.find((item) => item.status === 'approved')
  // Starts empty by design: an empty field falls back to the approved panel
  // prompt at submit time (see useComicVideo).
  const [motionPrompt, setMotionPrompt] = useState('')
  const online = !!workflows.status
  // Displayed reference: the card-06 uploaded override wins over card 05.
  const overrideRef = page ? videoReferenceOf(project, page.id) : undefined
  const sourceRef = overrideRef ?? source?.images[0]
  const cached = sourceRef ? getCachedImage(sourceRef) : undefined
  const sourceSrc = sourceRef ? (cached && !online ? cached : imageUrl(sourceRef)) : ''
  const folders = new Map<string, typeof workflows.workflows>()
  workflows.workflows.forEach((item) => {
    const list = folders.get(item.folder) ?? []
    list.push(item)
    folders.set(item.folder, list)
  })
  const refKey = page ? referenceKeyOf(project, page) : undefined
  const stale = Boolean(video && refKey && video.sourceImageId !== refKey)
  const canRender = busy || rendering || !sourceRef || !page
    || !online || !workflows.selectedPath

  const {
    bindRatio, widthText, heightText, durationText,
    onWidthChange, onHeightChange, onDurationChange, onBindChange, currentSettings,
  } = useVideoSizeSettings(sourceSrc)

  return (
    <div className="comic-video-body">
      <div className="video-top">
        <div className="video-col video-col-left">
          <div className="render-status">
            <span className={`render-dot${online ? ' online' : ''}`} />
            <strong>{online ? 'ComfyUI 已连接' : 'ComfyUI 未连接'}</strong>
            <button
              type="button"
              className={`btn small ghost render-refresh-btn${workflows.loading ? ' is-loading' : ''}`}
              disabled={workflows.loading}
              aria-label="刷新连接"
              title="刷新连接"
              onClick={() => void workflows.refresh()}
            >
              <Icon name="refresh" size={12} />
            </button>
          </div>
          {workflows.error && <p className="comic-error-inline">{workflows.error}</p>}

          <label className="field-label render-field render-workflow-select video-workflow-select">
            <select
              aria-label="图生视频工作流"
              value={workflows.selectedPath}
              disabled={workflows.loading}
              onChange={(event) => workflows.selectWorkflow(event.target.value)}
            >
              <option value="">请选择图生视频工作流</option>
              {[...folders].map(([folder, items]) => (
                <optgroup key={folder} label={folder}>
                  {items.map((item) => (
                    <option key={item.path} value={item.path}>{item.name}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          {!workflows.loading && online && !workflows.workflows.length && (
            <p className="comic-error-inline">
              未找到图生视频工作流。请在 ComfyUI 中保存一个同时带 LoadImage 与视频输出节点（如 SaveVideo）的工作流，再点刷新。
            </p>
          )}

          {(source || overrideRef) && sourceSrc && (
            <figure className="video-ref">
              <img src={sourceSrc} alt="参考图" loading="lazy" />
            </figure>
          )}
          <div className="video-ref-actions">
            <LocalImageUploadButton
              label={uploadingReference ? '处理中…' : '上传本地图片'}
              ghost
              disabled={!page || busy || rendering || uploadingReference}
              title={!page ? '请先审核通过本页故事' : undefined}
              onFile={onUploadReference}
            />
          </div>
        </div>

        <div className="video-col video-col-right">
          <ComicVideoSettings
            widthText={widthText}
            heightText={heightText}
            durationText={durationText}
            bindRatio={bindRatio}
            disabled={rendering}
            onWidthChange={onWidthChange}
            onHeightChange={onHeightChange}
            onDurationChange={onDurationChange}
            onBindChange={onBindChange}
          />

          <label className="field-label video-motion-field">
            提示词
            <textarea
              rows={5}
              value={motionPrompt}
              disabled={rendering}
              onChange={(event) => setMotionPrompt(event.target.value)}
            />
          </label>

          <div className="render-actions video-actions">
            <button
              type="button" className="btn small" disabled={canRender}
              onClick={() => onRender(motionPrompt, currentSettings())}
            >
              {video ? '重新生成视频' : '生成视频'}
            </button>
          </div>
          {error && !rendering && <p className="comic-error-inline">{error}</p>}
        </div>
      </div>

      <div className={`video-bottom${video ? '' : ' is-empty'}`}>
        {rendering && progress && (
          <RenderProgress label={operationLabel} progress={progress} onStop={onStop} />
        )}
        {stale && (
          <p className="comic-error-inline">
            参考图已变更，下方视频基于旧图生成，请重新生成。
          </p>
        )}
        {video ? (
          <ComicVideoPlayer video={video} />
        ) : (
          <div className="detail-empty render-empty">
            <span>点「生成视频」，以参考图为首帧生成短片。</span>
          </div>
        )}
        <div className="video-bottom-actions">
          <LocalImageUploadButton
            label={uploadingLocal ? '处理中…' : '上传本地视频'}
            ghost
            disabled={!page || busy || rendering || uploadingLocal}
            title={!page ? '请先审核通过本页故事' : undefined}
            accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v"
            onFile={onUploadLocal}
          />
        </div>
      </div>
    </div>
  )
}

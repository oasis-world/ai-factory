import { useState } from 'react'
import { imageUrl } from '../lib/comfyClient'
import { useVideoSizeSettings } from '../lib/useVideoSizeSettings'
import { ComicVideoSettings } from './ComicVideoSettings'
import { Icon } from './Icon'
import { StoryLoadingPill, StorySpinner } from './StoryLoader'
import { StoryClearableTextarea } from './StoryField'
import type { StoryStyleImage } from '../lib/storyTypes'
import type { StoryVideoState } from '../lib/useStoryVideo'

interface Props {
  active: StoryStyleImage
  video: StoryVideoState
}

/** Video workflow picker, size/duration fields and motion prompt for one image. */
export function StoryVideoComposer({ active, video }: Props) {
  const [motionPrompt, setMotionPrompt] = useState('')
  const previewSrc = imageUrl(active.image)
  const {
    bindRatio, widthText, heightText, durationText,
    onWidthChange, onHeightChange, onDurationChange, onBindChange, currentSettings,
  } = useVideoSizeSettings(previewSrc)
  const online = !!video.status
  const canGenerate = online && !!video.selectedPath && !video.busy

  return (
    <div className="story-video-composer">
      <label className="story-field">
        <span>图生视频工作流</span>
        <select
          className="story-select"
          aria-label="图生视频工作流"
          value={video.selectedPath}
          disabled={video.loading || !online}
          onChange={(event) => video.selectWorkflow(event.target.value)}
        >
          <option value="">{online ? '请选择图生视频工作流' : 'ComfyUI 未连接'}</option>
          {video.workflows.map((item) => (
            <option key={item.path} value={item.path}>{item.name}</option>
          ))}
        </select>
      </label>
      {video.loading && (
        <StoryLoadingPill label="正在读取图生视频工作流…" hint="连接本机 ComfyUI" />
      )}
      {!video.loading && !online && (
        <p className="story-notice">连接不到本机 ComfyUI，请先启动它再点刷新连接。</p>
      )}
      {!video.loading && online && video.workflows.length === 0 && (
        <p className="story-notice">未找到图生视频工作流。请在 ComfyUI 中保存带 LoadImage 与视频输出节点的工作流。</p>
      )}

      <ComicVideoSettings
        widthText={widthText}
        heightText={heightText}
        durationText={durationText}
        bindRatio={bindRatio}
        disabled={video.busy}
        onWidthChange={onWidthChange}
        onHeightChange={onHeightChange}
        onDurationChange={onDurationChange}
        onBindChange={onBindChange}
      />

      <label className="story-field">
        <span>动作提示词<span className="story-optional">可选</span></span>
        <StoryClearableTextarea
          ariaLabel="动作提示词"
          rows={3}
          value={motionPrompt}
          disabled={video.busy}
          onChange={setMotionPrompt}
          placeholder="留空则沿用工作流自带提示词，例如：镜头缓慢推进，微风吹动发丝，画面自然流动…"
        />
      </label>

      <div className="story-action-row">
        <button
          type="button"
          className="story-btn primary"
          disabled={!canGenerate}
          onClick={() => void video.generate(active, motionPrompt, currentSettings())}
        >
          {video.busy ? <StorySpinner size={14} light /> : <Icon name="clapper" size={15} />}
          {video.busy ? '正在生成视频…' : video.clips.length ? '再生成一条视频' : '生成视频'}
        </button>
      </div>
    </div>
  )
}

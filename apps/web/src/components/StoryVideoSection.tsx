import { imageUrl } from '../lib/comfyClient'
import { isPlayableVideo } from '../lib/comfyVideo'
import { Icon } from './Icon'
import { StoryCard } from './StoryCard'
import { StoryProgressBar } from './StoryProgressBar'
import { StoryVideoComposer } from './StoryVideoComposer'
import type { StoryImagesState } from '../lib/useStoryImages'
import type { StoryVideoState } from '../lib/useStoryVideo'
import '../styles/comic-video.css'

interface Props {
  images: StoryImagesState
  video: StoryVideoState
}

/** Step 03: animate a generated style image into a short clip. */
export function StoryVideoSection({ images, video }: Props) {
  const active = images.active
  const clip = video.activeClip
  const online = !!video.status

  return (
    <StoryCard
      cardId="video"
      domId="story-video"
      step="03"
      title="视频生成"
      hint="选一张生成的风格图作为首帧，用图生视频工作流创作短片；可调整分辨率、时长与动作提示词。"
    >
      {!active ? (
        <div className="story-empty">
          先在上一步为网页图片生成至少一张风格图，它会自动出现在这里作为视频首帧。
        </div>
      ) : (
        <div className="story-video-split">
          <div className="story-video-left">
            <label className="story-field">
              <span>视频首帧（已生成的风格图）</span>
              <select
                className="story-select"
                aria-label="视频首帧"
                value={active.id}
                disabled={video.busy}
                onChange={(event) => {
                  const target = images.all.find((item) => item.id === event.target.value)
                  if (target) images.select(target)
                }}
              >
                {images.all.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.styleLabel} · {item.sourceLabel}
                  </option>
                ))}
              </select>
            </label>
            <figure className="story-video-ref">
              <img src={imageUrl(active.image)} alt={`${active.styleLabel} 风格图`} />
              <figcaption>{active.styleLabel} · {active.sourceLabel}</figcaption>
            </figure>
          </div>
          <StoryVideoComposer key={active.id} active={active} video={video} />
        </div>
      )}

      {video.error && <p className="story-error" role="alert">{video.error}</p>}
      {video.busy && video.progress && (
        <StoryProgressBar label="正在生成视频…" progress={video.progress} onStop={video.stop} />
      )}

      {video.clips.length > 0 && (
        <div className="story-video-results">
          {video.clips.length > 1 && (
            <div className="story-clip-tabs">
              {video.clips.map((item, index) => (
                <button
                  type="button"
                  key={item.id}
                  className={`story-chip${item.id === video.activeId ? ' is-active' : ''}`}
                  disabled={video.busy}
                  onClick={() => video.selectClip(item.id)}
                >
                  视频 {video.clips.length - index} · {item.label}
                </button>
              ))}
            </div>
          )}
          {clip && (
            <figure className="story-video-result">
              <div className="story-video-frame">
                {isPlayableVideo(clip.ref.filename) ? (
                  <video src={imageUrl(clip.ref)} controls playsInline preload="metadata" />
                ) : (
                  <img src={imageUrl(clip.ref)} alt="生成的视频" />
                )}
                <a
                  className="story-download-fab"
                  href={imageUrl(clip.ref)}
                  download={clip.ref.filename}
                  title="下载视频"
                  aria-label="下载视频"
                >
                  <Icon name="download" size={16} />
                </a>
              </div>
              <figcaption>
                <strong>{clip.label}</strong>
                <span>{clip.width}×{clip.height} · {clip.durationSec}s · {clip.workflowName}</span>
              </figcaption>
            </figure>
          )}
        </div>
      )}
      {!online && video.clips.length > 0 && (
        <p className="story-notice">ComfyUI 未连接，已生成的视频仍可预览，但暂不能继续生成。</p>
      )}
    </StoryCard>
  )
}

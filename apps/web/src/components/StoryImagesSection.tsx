import { Icon } from './Icon'
import { StoryCard } from './StoryCard'
import { StoryImageCard } from './StoryImageCard'
import { StoryLoadingPill } from './StoryLoader'
import { StoryProgressBar } from './StoryProgressBar'
import type { ImageEditWorkflows } from '../lib/useImageEditWorkflows'
import type { StoryImagesState } from '../lib/useStoryImages'
import type { StorySourceState } from '../lib/useStorySource'

interface Props {
  source: StorySourceState
  imageEdit: ImageEditWorkflows
  images: StoryImagesState
}

/** Step 02: pick the image-to-image workflow and restyle each extracted image. */
export function StoryImagesSection({ source, imageEdit, images }: Props) {
  const page = source.page
  if (!page) return null
  const online = !!imageEdit.status
  const busy = !!images.busyKey

  return (
    <StoryCard
      cardId="images"
      domId="story-images"
      step="02"
      title="图片风格化"
      hint="每张网页图片都会作为参考图；选一种风格，用本地 ComfyUI 图生图工作流生成不同风格的新图，结果会自动成为下一步的视频素材。"
    >
      <div className="story-toolbar">
        <label className="story-field story-field-grow">
          <span>图生图工作流</span>
          <select
            className="story-select"
            aria-label="图生图工作流"
            value={imageEdit.selectedPath}
            disabled={imageEdit.loading || !online}
            onChange={(event) => imageEdit.selectWorkflow(event.target.value)}
          >
            <option value="">{online ? '请选择图生图工作流' : 'ComfyUI 未连接'}</option>
            {imageEdit.workflows.map((item) => (
              <option key={item.path} value={item.path}>{item.name}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="story-btn ghost"
          disabled={imageEdit.loading}
          onClick={() => void imageEdit.refresh()}
        >
          <Icon name="refresh" size={13} /> 刷新
        </button>
      </div>

      {imageEdit.loading && (
        <StoryLoadingPill label="正在读取图生图工作流…" hint="连接本机 ComfyUI" />
      )}
      {!imageEdit.loading && !online && (
        <p className="story-notice">连接不到本机 ComfyUI。请先启动它，再点击右上角的刷新连接。</p>
      )}
      {!imageEdit.loading && online && imageEdit.workflows.length === 0 && (
        <p className="story-notice">
          未找到图生图工作流。请在 ComfyUI 中保存一个带 LoadImage、提示词输入与 SaveImage 的编辑工作流，再点刷新。
        </p>
      )}
      {imageEdit.error && <p className="story-error">{imageEdit.error}</p>}
      {images.error && <p className="story-error" role="alert">{images.error}</p>}

      {images.busyKey && images.progress && (
        <StoryProgressBar label="正在生成风格图…" progress={images.progress} onStop={images.stop} />
      )}

      {page.images.length === 0 ? (
        <div className="story-empty">
          没有可用的图片了。可以重新提炼网页，或直接跳到下方用文字配音。
        </div>
      ) : (
        <div className="story-image-grid">
          {page.images.map((image, index) => (
            <StoryImageCard
              key={`${source.epoch}-${image.id}`}
              index={index}
              image={image}
              caption={source.analysis?.imageCaptions[image.originalIndex]}
              results={images.results[image.id] ?? []}
              activeId={images.active?.id ?? ''}
              busy={images.busyKey === image.id}
              progress={images.progress}
              disabled={!online || !imageEdit.selectedPath || busy}
              onGenerate={(style) => void images.generate(image, style)}
              onSelect={images.select}
              onDelete={() => {
                images.discard(image.id)
                source.removeImage(image.id)
              }}
              onInvalid={() => {
                images.discard(image.id)
                source.removeImage(image.id)
              }}
              onStop={images.stop}
            />
          ))}
        </div>
      )}
    </StoryCard>
  )
}

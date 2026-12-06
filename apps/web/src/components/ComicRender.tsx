import { useEffect, useRef } from 'react'
import type { ComicProject } from '../lib/comicStore'
import { cacheImages } from '../lib/imageCache'
import type { RenderProgress as ProgressState } from '../lib/useComicS4'
import type { ComfyWorkflows } from '../lib/useComfyWorkflows'
import { useCardFocus } from './CardFocus'
import { ComicRenderImageCard } from './ComicRenderImageCard'
import { ComicRenderSetup } from './ComicRenderSetup'
import { RenderProgress } from './RenderProgress'
import { RenderSection } from './RenderSection'
import '../styles/comic-render.css'

interface Props {
  project: ComicProject | null
  comfy: ComfyWorkflows
  busy: boolean
  error: string
  errorPanelId: string | null
  progress: ProgressState | null
  renderingId: string | null
  /** Single-panel regeneration shows progress inside that panel's card. */
  singleRender: boolean
  operationLabel: string
  showProgress: boolean
  onStop: () => void
  onRenderAll: (force: boolean) => void
  onRenderPanel: (panelId: string) => void
  onApproveImage: (imageId: string) => void
}

/** S4 body: setup sections plus per-panel generation and review. */
export function ComicRender({
  project, comfy, busy, error, errorPanelId, progress, renderingId, singleRender,
  operationLabel, showProgress, onStop, onRenderAll, onRenderPanel, onApproveImage,
}: Props) {
  const needProject = <p className="pipeline-placeholder">请先在第 1 步创建或选择一个漫画项目。</p>
  const labels = new Map<string, string>()
  const order = new Map<string, number>()
  let cursor = 0
  project?.pages.forEach((page) => page.panels.forEach((panel, index) => {
    labels.set(panel.id, `第 ${page.index} 页 · 第 ${index + 1} 格`)
    order.set(panel.id, (cursor += 1))
  }))
  // Backfill older images once ComfyUI is reachable again (they were generated
  // before local caching existed). New images are cached at generation time.
  const backfilled = useRef('')
  useEffect(() => {
    if (!comfy.status || !project || backfilled.current === project.id) return
    backfilled.current = project.id
    void cacheImages(project.images.flatMap((item) => item.images))
  }, [comfy.status, project])

  const images = project?.images ?? []
  const ordered = [...images].sort((a, b) =>
    (order.get(a.panelId) ?? Number.MAX_SAFE_INTEGER)
    - (order.get(b.panelId) ?? Number.MAX_SAFE_INTEGER))
  const approved = images.filter((image) => image.status === 'approved').length
  const cardFocus = useCardFocus()
  // Once every panel image passes review, glide into the final export card.
  const approveImage = (id: string) => {
    onApproveImage(id)
    if (cardFocus.focusedId === 'images' && approved + 1 === images.length) {
      cardFocus.advanceTo('deliver')
    }
  }
  const ready = project?.prompts.filter((prompt) => prompt.status === 'approved').length ?? 0
  // Workflows now come from the S3 style choice at render time, so an empty
  // comfy.graph (no manual selection) must not block the buttons.
  const canRender = busy || !comfy.status || !ready

  return (
    <div className="comic-render-body">
      <ComicRenderSetup comfy={comfy} />

      <RenderSection title="③ 逐格出图" hint={`${approved}/${images.length} 张已通过 · ${ready} 格提示词已就绪`}>
        {!project ? needProject : (
          <>
            <div className="render-actions">
              <button type="button" className="btn small" disabled={canRender} onClick={() => onRenderAll(false)}>
                生成缺失图片
              </button>
              <button type="button" className="btn small ghost" disabled={canRender} onClick={() => onRenderAll(true)}>
                全部重新生成
              </button>
            </div>
            {!comfy.status && (
              <p className="comic-warning">连接不到 ComfyUI：请先启动本机服务（默认 127.0.0.1:8188），再点击「刷新连接」。</p>
            )}
            {error && !busy && !errorPanelId && <p className="comic-error-inline">{error}</p>}
            {showProgress && progress && (
              <RenderProgress label={operationLabel} progress={progress} onStop={onStop} />
            )}
            {images.length === 0 ? (
              <div className="detail-empty render-empty">
                <p>还没有生成的图片</p>
                <span>在 S3 审核通过提示词后，点「生成缺失图片」开始逐格出图。</span>
              </div>
            ) : (
              <ol className="render-image-list">
                {ordered.map((image) => (
                  <ComicRenderImageCard
                    key={`${image.id}:${image.version}`}
                    image={image}
                    label={labels.get(image.panelId) ?? '未知分格'}
                    busy={busy}
                    error={errorPanelId === image.panelId ? error : ''}
                    rendering={singleRender && renderingId === image.panelId}
                    online={!!comfy.status}
                    progress={progress}
                    operationLabel={operationLabel}
                    onStop={onStop}
                    onApprove={() => approveImage(image.id)}
                    onRegenerate={() => onRenderPanel(image.panelId)}
                  />
                ))}
              </ol>
            )}
          </>
        )}
      </RenderSection>
    </div>
  )
}

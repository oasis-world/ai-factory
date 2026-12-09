import { useEffect, useRef } from 'react'
import { composePagePrompt } from '@comic'
import type { ImagePrompt } from '@prompt-types'
import { S2_LAYOUTS, type ComicProject } from '../lib/comicStore'
import { cacheImages } from '../lib/imageCache'
import type { RenderProgress as ProgressState } from '../lib/useComicS4'
import type { ExportFormat } from '../lib/useComicExport'
import type { ComfyWorkflows } from '../lib/useComfyWorkflows'
import type { RenderProvider } from '../lib/imageProviders'
import { ComicExport } from './ComicExport'
import { ComicRenderImageCard } from './ComicRenderImageCard'
import { ComicRenderSetup } from './ComicRenderSetup'
import { RenderProgress } from './RenderProgress'
import { RenderSection } from './RenderSection'
import '../styles/comic-render.css'
import '../styles/comic-deliver.css'

interface Props {
  project: ComicProject | null
  comfy: ComfyWorkflows
  busy: boolean
  error: string
  progress: ProgressState | null
  rendering: boolean
  operationLabel: string
  workingExport: boolean
  exportError: string
  provider: RenderProvider
  onProviderChange: (next: RenderProvider) => void
  onStop: () => void
  onRenderPage: () => void
  onRenderPageCloud: () => void
  onApproveImage: (imageId: string) => void
  onExport: (format: ExportFormat) => void
}

/** S4 body: one whole-page comic render per run, plus the merged export. */
export function ComicRender({
  project, comfy, busy, error, progress, rendering, operationLabel, provider,
  onProviderChange, workingExport, exportError, onStop, onRenderPage,
  onRenderPageCloud, onApproveImage, onExport,
}: Props) {
  const needProject = <p className="pipeline-placeholder">请先在第 1 步创建或选择一个漫画项目。</p>
  // Backfill older images once ComfyUI is reachable again (they were generated
  // before local caching existed). New images are cached at generation time.
  const backfilled = useRef('')
  useEffect(() => {
    if (!comfy.status || !project || backfilled.current === project.id) return
    backfilled.current = project.id
    void cacheImages(project.images.flatMap((item) => item.images))
  }, [comfy.status, project])

  const page = project?.pages.find((item) => item.status === 'approved')
  const pageRender = project && page
    ? project.images.find((image) => image.scope === 'page' && image.panelId === page.id)
    : undefined
  const approvedPrompts = project && page
    ? page.panels.map((panel) => project.prompts.find((prompt) =>
        prompt.panelId === panel.id && prompt.status === 'approved'))
    : []
  const promptsReady = approvedPrompts.length > 0 && approvedPrompts.every(Boolean)
  const layout = S2_LAYOUTS.find((item) => item.id === page?.layout)
  // Shown before generating; the stored render keeps its own copy of the prompt.
  const pagePrompt = promptsReady && page
    ? composePagePrompt(
        approvedPrompts as ImagePrompt[], page.layout, project?.style,
        page.panels.map((panel) => panel.shape),
      )
    : ''
  const canRender = busy || !page || !promptsReady
    || (provider === 'local' && !comfy.status)

  return (
    <div className="comic-render-body">
      <ComicRenderSetup comfy={comfy} provider={provider} onProviderChange={onProviderChange} />

      <RenderSection
        title="④ 整页出图"
        hint={`${layout?.label ?? '按版式'} · ${page?.panels.length ?? 0} 格 · ${promptsReady ? '提示词已就绪' : '等待提示词'}`}
      >
        {!project ? needProject : (
          <>
            <div className="render-actions">
              <button
                type="button" className="btn small" disabled={canRender}
                onClick={provider === 'router' ? onRenderPageCloud : onRenderPage}
              >
                {pageRender ? '重新生成整页' : '生成整页漫画'}
              </button>
            </div>
            {provider === 'local' && !comfy.status && (
              <p className="comic-warning">连接不到 ComfyUI：请先启动本机服务（默认 127.0.0.1:8188），再点击「刷新连接」。</p>
            )}
            {error && !busy && !rendering && <p className="comic-error-inline">{error}</p>}
            {rendering && progress && (
              <RenderProgress label={operationLabel} progress={progress} onStop={onStop} />
            )}
            {pagePrompt && (
              <details className="render-prompt-detail">
                <summary>整页提示词（由版式与每格分镜自动拼装）</summary>
                <pre>{pagePrompt}</pre>
              </details>
            )}
            {pageRender ? (
              <ol className="render-image-list">
                <ComicRenderImageCard
                  key={`${pageRender.id}:${pageRender.version}`}
                  image={pageRender}
                  label="整页漫画"
                  busy={busy}
                  error=""
                  rendering={false}
                  online={!!comfy.status}
                  progress={null}
                  operationLabel={operationLabel}
                  onStop={onStop}
                  onApprove={() => onApproveImage(pageRender.id)}
                  onRegenerate={onRenderPage}
                />
              </ol>
            ) : (
              <div className="detail-empty render-empty">
                <p>还没有整页漫画</p>
                <span>{!page
                  ? '请先审核通过本页故事以生成分页。'
                  : !promptsReady
                    ? '请先审核通过本页提示词。'
                    : '点「生成整页漫画」按版式一次成图。'}</span>
              </div>
            )}
          </>
        )}
      </RenderSection>

      <RenderSection title="④ 导出" hint="合成后的整页 → PDF / CBZ / PNG">
        <ComicExport
          project={project}
          busy={busy}
          working={workingExport}
          error={exportError}
          onExport={onExport}
        />
      </RenderSection>
    </div>
  )
}

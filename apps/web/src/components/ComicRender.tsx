import { useEffect, useRef } from 'react'
import type { ComicProject } from '../lib/comicStore'
import { cacheImages } from '../lib/imageCache'
import type { RenderProgress as ProgressState } from '../lib/useComicS4'
import { latestPageRender } from '../lib/comicStore'
import type { ExportFormat } from '../lib/useComicExport'
import type { ComfyWorkflows } from '../lib/useComfyWorkflows'
import type { ConnectorWorkflows } from '../lib/useConnectorWorkflows'
import type { RenderProvider } from '../lib/imageProviders'
import { ComicExport } from './ComicExport'
import { ComicRenderImageCard } from './ComicRenderImageCard'
import { ComicRenderSetup } from './ComicRenderSetup'
import { LocalImageUploadButton } from './LocalImageUploadButton'
import { RenderProgress } from './RenderProgress'
import '../styles/comic-render.css'
import '../styles/comic-deliver.css'

interface Props {
  project: ComicProject | null
  comfy: ComfyWorkflows
  connector: ConnectorWorkflows
  busy: boolean
  error: string
  progress: ProgressState | null
  rendering: boolean
  operationLabel: string
  workingExport: boolean
  exportError: string
  provider: RenderProvider
  /** True while the card is expanded or enlarged: drives connector polling. */
  connectorPolling: boolean
  onProviderChange: (next: RenderProvider) => void
  onStop: () => void
  onRenderPage: () => void
  onRenderPageConnector: () => void
  onApproveImage: (imageId: string) => void
  onUploadLocal: (file: File) => void
  uploadingLocal: boolean
  onExport: (format: ExportFormat) => void
  onStartNewPage: () => void
}

/** 05 card body: flat setup + whole-page render + merged export row. */
export function ComicRender({
  project, comfy, connector, busy, error, progress, rendering, operationLabel, provider,
  connectorPolling,
  onProviderChange, workingExport, exportError, onStop, onRenderPage,
  onRenderPageConnector, onApproveImage, onUploadLocal, uploadingLocal, onExport,
  onStartNewPage,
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

  // While this card is visible in connector mode, re-check the heartbeat every
  // 3 s (and once immediately) so it flips online by itself. Collapsing the
  // card stops the polling. An offline → online flip means the connector
  // (re)started, so re-pull the synced workflow list for the dropdown too.
  const refreshHeartbeat = connector.refreshHeartbeat
  const refreshWorkflows = connector.refresh
  const online = connector.online
  useEffect(() => {
    if (provider !== 'connector' || !connectorPolling) return
    let wasOnline = online
    const tick = async () => {
      const next = await refreshHeartbeat()
      if (next === null) return
      if (next && !wasOnline) void refreshWorkflows()
      wasOnline = next
    }
    void tick()
    const timer = window.setInterval(() => void tick(), 3000)
    return () => window.clearInterval(timer)
  }, [provider, connectorPolling, online, refreshHeartbeat, refreshWorkflows])

  const page = project?.pages.find((item) => item.status === 'approved')
  // Show the newest candidate for review; the approved formal render (which
  // thumbnails, export and publishing keep using) may be an older record.
  const pageRender = project && page ? latestPageRender(project, page) : undefined
  const approvedPrompts = project && page
    ? page.panels.map((panel) => project.prompts.find((prompt) =>
        prompt.panelId === panel.id && prompt.status === 'approved'))
    : []
  const promptsReady = approvedPrompts.length > 0 && approvedPrompts.every(Boolean)
  const activeWorkflows = provider === 'connector' ? connector : comfy
  const folders = new Map<string, typeof activeWorkflows.workflows>()
  activeWorkflows.workflows.forEach((item) => {
    const list = folders.get(item.folder) ?? []
    list.push(item)
    folders.set(item.folder, list)
  })
  const canRender = busy || !page || !promptsReady
    || (provider === 'local' && (!comfy.status || !comfy.selectedPath))
    || (provider === 'connector' && !connector.selectedPath)

  return (
    <div className="comic-render-body">
      <div className="render-config-col">
        <ComicRenderSetup
          comfy={comfy} connector={connector}
          provider={provider} onProviderChange={onProviderChange}
        />

        {project && (
          <div className="render-actions">
            {provider !== 'router' && (
              <label className="field-label render-field render-workflow-select">
                <select
                  aria-label="出图工作流"
                  value={activeWorkflows.selectedPath}
                  disabled={activeWorkflows.loading}
                  onChange={(event) => void activeWorkflows.selectWorkflow(event.target.value)}
                >
                  <option value="">请选择出图工作流</option>
                  {[...folders].map(([folder, items]) => (
                    <optgroup key={folder} label={folder}>
                      {items.map((item) => (
                        <option key={item.path} value={item.path}>{item.name}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>
            )}
            {provider === 'router' ? (
              <p className="render-setup-hint">云端生图功能，敬请期待。</p>
            ) : (
              <button
                type="button" className="btn small" disabled={canRender}
                onClick={provider === 'connector' ? onRenderPageConnector : onRenderPage}
              >
                {pageRender ? '重新生成图片' : '生成图片'}
              </button>
            )}
          </div>
        )}
        {error && !busy && !rendering && <p className="comic-error-inline">{error}</p>}
      </div>

      <div className="render-content-col">
        {!project ? needProject : (
          <>
            {rendering && progress && (
              <RenderProgress label={operationLabel} progress={progress} onStop={onStop} />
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
                  online={provider === 'connector' ? connector.online : !!comfy.status}
                  progress={null}
                  operationLabel={operationLabel}
                  onStop={onStop}
                  onApprove={() => onApproveImage(pageRender.id)}
                  onUploadLocal={onUploadLocal}
                  uploading={uploadingLocal}
                />
              </ol>
            ) : (
              <div className="detail-empty render-empty">
                <span>{!page
                  ? '请先审核通过本页故事。'
                  : !promptsReady
                    ? '请先审核通过提示词，或直接上传本地图片。'
                    : '点「生成图片」，或上传本地图片。'}</span>
                <LocalImageUploadButton
                  label={uploadingLocal ? '处理中…' : '上传本地图片'}
                  ghost
                  disabled={!page || busy || uploadingLocal}
                  title={!page ? '请先审核通过本页故事' : undefined}
                  onFile={onUploadLocal}
                />
              </div>
            )}
            <ComicExport
              project={project}
              busy={busy}
              working={workingExport}
              error={exportError}
              onExport={onExport}
              onStartNewPage={onStartNewPage}
            />
          </>
        )}
      </div>
    </div>
  )
}

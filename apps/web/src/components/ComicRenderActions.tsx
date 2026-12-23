import type { ComfyWorkflows } from '../lib/useComfyWorkflows'
import type { ConnectorWorkflows } from '../lib/useConnectorWorkflows'
import type { RenderProvider } from '../lib/imageProviders'

interface Props {
  provider: RenderProvider
  activeWorkflows: ComfyWorkflows | ConnectorWorkflows
  canRender: boolean
  hasRender: boolean
  onRenderPage: () => void
  onRenderPageConnector: () => void
}

/** 05 card: workflow dropdown (grouped by folder) plus the generate button. */
export function ComicRenderActions({
  provider, activeWorkflows, canRender, hasRender, onRenderPage, onRenderPageConnector,
}: Props) {
  const folders = new Map<string, typeof activeWorkflows.workflows>()
  activeWorkflows.workflows.forEach((item) => {
    const list = folders.get(item.folder) ?? []
    list.push(item)
    folders.set(item.folder, list)
  })

  return (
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
          {hasRender ? '重新生成图片' : '生成图片'}
        </button>
      )}
    </div>
  )
}

import type { RenderProvider } from '../lib/imageProviders'
import type { ComfyWorkflows } from '../lib/useComfyWorkflows'
import type { ConnectorWorkflows } from '../lib/useConnectorWorkflows'
import { Icon } from './Icon'
import '../styles/comic-render.css'

interface Props {
  comfy: ComfyWorkflows
  connector: ConnectorWorkflows
  provider: RenderProvider
  onProviderChange: (next: RenderProvider) => void
}

/** 05 card setup: narrow provider switch; per-mode connection row. */
export function ComicRenderSetup({ comfy, connector, provider, onProviderChange }: Props) {
  const refresh = provider === 'connector' ? connector.refresh : comfy.refresh
  const loading = provider === 'connector' ? connector.loading : comfy.loading
  const online = provider === 'connector' ? connector.online : !!comfy.status
  const statusText = provider === 'connector'
    ? (connector.online ? '连接器在线' : '连接器离线')
    : (comfy.status ? 'ComfyUI 已连接' : 'ComfyUI 未连接')
  const error = provider === 'connector' ? connector.error : (comfy.error || '')

  return (
    <div className="render-setup">
      <div className="render-provider-switch">
        <button
          type="button"
          className={provider === 'local' ? 'is-active' : ''}
          onClick={() => onProviderChange('local')}
        >
          本地
        </button>
        <button
          type="button"
          className={provider === 'connector' ? 'is-active' : ''}
          onClick={() => onProviderChange('connector')}
        >
          连接器
        </button>
        <button
          type="button"
          className={provider === 'router' ? 'is-active' : ''}
          onClick={() => onProviderChange('router')}
        >
          云端
        </button>
      </div>

      {provider !== 'router' && (
        <>
          <div className="render-status">
            <span className={`render-dot${online ? ' online' : ''}`} />
            <strong>{statusText}</strong>
            <button
              type="button"
              className={`btn small ghost render-refresh-btn${loading ? ' is-loading' : ''}`}
              disabled={loading}
              aria-label="刷新连接"
              title="刷新连接"
              onClick={() => void refresh()}
            >
              <Icon name="refresh" size={12} />
            </button>
          </div>
          {error && <p className="comic-error-inline">{error}</p>}
          {provider === 'connector' && !connector.online && !error && (
            <p className="comic-error-inline">
              未检测到连接器，请点刷新。任务会排队，连接器上线即可执行。
            </p>
          )}
          {provider === 'connector' && (
            <p className="render-setup-hint">
              使用一台远程的Apple M1 Max 64GB内存电脑来生图。
            </p>
          )}
        </>
      )}
    </div>
  )
}

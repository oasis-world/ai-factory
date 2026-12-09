import type { RenderProvider } from '../lib/imageProviders'
import type { ComfyWorkflows } from '../lib/useComfyWorkflows'
import { Icon } from './Icon'
import '../styles/comic-render.css'

/** 05 card setup: narrow provider switch; local-only connection row. */
export function ComicRenderSetup({ comfy, provider, onProviderChange }: {
  comfy: ComfyWorkflows
  provider: RenderProvider
  onProviderChange: (next: RenderProvider) => void
}) {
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
          className={provider === 'router' ? 'is-active' : ''}
          onClick={() => onProviderChange('router')}
        >
          云端
        </button>
      </div>

      {provider === 'local' && (
        <>
          <div className="render-status">
            <span className={`render-dot${comfy.status ? ' online' : ''}`} />
            <strong>ComfyUI {comfy.status ? '已连接' : '未连接'}</strong>
            <button
              type="button"
              className={`btn small ghost render-refresh-btn${comfy.loading ? ' is-loading' : ''}`}
              disabled={comfy.loading}
              aria-label="刷新连接"
              title="刷新连接"
              onClick={() => void comfy.refresh()}
            >
              <Icon name="refresh" size={12} />
            </button>
          </div>
          {comfy.error && <p className="comic-error-inline">{comfy.error}</p>}
        </>
      )}
    </div>
  )
}

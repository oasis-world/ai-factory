import { OPENCODE_PRESETS } from '@comic'
import { Icon } from './Icon'
import type { CloudConfig } from '../lib/useComicProvider'

interface Props {
  kind: 'local' | 'cloud'
  onKindChange: (kind: 'local' | 'cloud') => void
  localModels: string[]
  localModel: string
  onLocalModelChange: (model: string) => void
  onRefresh: () => void
  error: string
  cloud: CloudConfig
  onCloudChange: (cloud: CloudConfig) => void
  /** Server proxy has an OpenCode key: the browser never sees it. */
  serverCloud: boolean
  /** Local Ollama was unreachable, so the picker flipped to cloud. */
  autoSwitched: boolean
}

export function ComicProviderSettings({
  kind, onKindChange, localModels, localModel, onLocalModelChange,
  onRefresh, error, cloud, onCloudChange, serverCloud, autoSwitched,
}: Props) {
  return (
    <div className="comic-settings-body">
      <div className="pipeline-inline-head">
        <button type="button" className="btn small ghost" onClick={onRefresh}>刷新模型</button>
      </div>

      {error && <p className="comic-error-inline">{error}</p>}
      {autoSwitched && kind === 'cloud' && (
        <p className="cloud-note">
          <Icon name="spark" size={13} /> 本地 Ollama 不可用，已自动切换到云端 OpenCode 模型。
        </p>
      )}

      <div className="kind-switch">
        <button
          type="button"
          className={kind === 'local' ? 'active' : ''}
          onClick={() => onKindChange('local')}
        >
          本地 Ollama
        </button>
        <button
          type="button"
          className={kind === 'cloud' ? 'active' : ''}
          onClick={() => onKindChange('cloud')}
        >
          云端 OpenCode
        </button>
      </div>

      {kind === 'local' ? (
        <label className="field-label">
          本地模型
          <select value={localModel} onChange={(event) => onLocalModelChange(event.target.value)}>
            {localModels.length === 0
              ? <option value="">未检测到模型</option>
              : localModels.map((model) => <option key={model} value={model}>{model}</option>)}
          </select>
        </label>
      ) : (
        <div className="cloud-config">
          <div className="preset-row">
            {OPENCODE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`chip${cloud.model === preset.model ? ' selected' : ''}`}
                onClick={() => onCloudChange({ ...cloud, model: preset.model })}
              >
                {preset.label}
              </button>
            ))}
          </div>
          {!serverCloud && (
            <>
              <label className="field-label">Base URL
                <input
                  value={cloud.baseUrl}
                  onChange={(event) => onCloudChange({ ...cloud, baseUrl: event.target.value })}
                />
              </label>
              <label className="field-label">OpenCode Go API Key
                <input
                  type="password"
                  value={cloud.apiKey}
                  placeholder="oc_sk_…（OpenCode Go 个人/API Key）"
                  onChange={(event) => onCloudChange({ ...cloud, apiKey: event.target.value })}
                />
              </label>
            </>
          )}
          <label className="field-label">模型 ID
            <input
              value={cloud.model}
              onChange={(event) => onCloudChange({ ...cloud, model: event.target.value })}
            />
          </label>
          <p className="cloud-note">
            <Icon name="spark" size={13} /> {serverCloud
              ? '云端模型经服务端代理（Supabase Edge Function）调用，API Key 只存服务端密钥，无需填写。'
              : '本地调试用：key 只存本机浏览器；部署到云端后改由服务端密钥（OPENCODE_API_KEY）提供。'}
          </p>
        </div>
      )}
    </div>
  )
}

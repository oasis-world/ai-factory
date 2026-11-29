import { GEMMA_PRESETS } from '@comic'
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
}

export function ComicProviderSettings({
  kind, onKindChange, localModels, localModel, onLocalModelChange,
  onRefresh, error, cloud, onCloudChange,
}: Props) {
  return (
    <div className="comic-settings-body">
      <div className="pipeline-inline-head">
        <button type="button" className="btn small ghost" onClick={onRefresh}>刷新模型</button>
      </div>

      {error && <p className="comic-error-inline">{error}</p>}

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
          云端 Gemma 4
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
            {GEMMA_PRESETS.map((preset) => (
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
          <label className="field-label">Base URL
            <input
              value={cloud.baseUrl}
              onChange={(event) => onCloudChange({ ...cloud, baseUrl: event.target.value })}
            />
          </label>
          <label className="field-label">Gemini API Key
            <input
              type="password"
              value={cloud.apiKey}
              placeholder="AI Studio 生成的 key"
              onChange={(event) => onCloudChange({ ...cloud, apiKey: event.target.value })}
            />
          </label>
          <label className="field-label">模型 ID
            <input
              value={cloud.model}
              onChange={(event) => onCloudChange({ ...cloud, model: event.target.value })}
            />
          </label>
          <p className="cloud-note">
            <Icon name="spark" size={13} /> 原型阶段 key 存在本机 localStorage；上线时必须移到服务端。
          </p>
        </div>
      )}
    </div>
  )
}

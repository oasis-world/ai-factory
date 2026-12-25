import { useEffect, useState } from 'react'
import { navigate, PATHS } from '../lib/router'
import type { ProviderState } from '../lib/useComicProvider'
import { ComicProviderSettings } from './ComicProviderSettings'
import { Icon } from './Icon'

interface Props {
  provider: ProviderState
  online: boolean
  refreshing: boolean
  onRefresh: () => void
}

/** Story Studio heading: title, model picker modal and ComfyUI connection. */
export function StoryHeader({ provider, online, refreshing, onRefresh }: Props) {
  const [modelOpen, setModelOpen] = useState(false)
  const label = provider.providerKind === 'cloud'
    ? (provider.cloud.model || 'Hy4 flash')
    : (provider.localModel || 'local')

  useEffect(() => {
    if (!modelOpen) return
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setModelOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [modelOpen])

  return (
    <header className="story-head">
      <div className="story-head-copy">
        <span className="page-kicker"><Icon name="spark" size={14} /> Story Studio</span>
        <h1 className="story-title">创作故事</h1>
        <p className="story-subtitle">
          粘贴网页链接，做成视频短片，或用「图文版」生成封面与有声故事书；生成多本后可进入刷书测试页上下滑动收听。
        </p>
      </div>
      <div className="story-head-actions">
        <button
          type="button"
          className="story-btn soft"
          title="上下滑动刷已生成的有声故事书（社区原型测试页）"
          onClick={() => navigate(PATHS.storyFeed)}
        >
          <Icon name="play" size={13} /> 刷故事书
        </button>
        <button
          type="button"
          className="story-model-chip"
          title="选择本地或云端模型"
          onClick={() => setModelOpen(true)}
        >
          <Icon name="engine" size={14} /> 模型：{label}
        </button>
        <div className={`story-conn${online ? ' is-online' : ''}`}>
          <span className="story-conn-dot" />
          <div className="story-conn-copy">
            <strong>{online ? 'ComfyUI 已连接' : 'ComfyUI 未连接'}</strong>
            <span>{online ? '本地工作流可用' : '请先启动本机 ComfyUI'}</span>
          </div>
          <button
            type="button"
            className={`story-refresh-btn${refreshing ? ' is-loading' : ''}`}
            aria-label="刷新连接"
            title="刷新连接"
            disabled={refreshing}
            onClick={onRefresh}
          >
            <Icon name="refresh" size={13} />
          </button>
        </div>
      </div>

      {modelOpen && (
        <div className="story-modal" role="presentation" onClick={() => setModelOpen(false)}>
          <section
            className="panel story-model-panel"
            role="dialog"
            aria-label="模型调用"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="story-model-head">
              <div>
                <h2 className="panel-title">模型调用</h2>
                <p className="panel-hint">本地 Ollama / 云端 OpenCode · 当前 {label}</p>
              </div>
              <button type="button" className="btn small ghost" onClick={() => setModelOpen(false)}>
                关闭
              </button>
            </div>
            <ComicProviderSettings
              kind={provider.providerKind}
              onKindChange={provider.setProviderKind}
              localModels={provider.localModels}
              localModel={provider.localModel}
              onLocalModelChange={provider.setLocalModel}
              onRefresh={provider.refreshModels}
              error={provider.error}
              cloud={provider.cloud}
              onCloudChange={provider.setCloud}
              serverCloud={provider.serverCloud}
              autoSwitched={provider.autoSwitched}
            />
            <div className="story-model-foot">
              <button type="button" className="btn" onClick={() => setModelOpen(false)}>完成</button>
            </div>
          </section>
        </div>
      )}
    </header>
  )
}

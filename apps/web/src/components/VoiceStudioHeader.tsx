import { Icon } from './Icon'

interface Props {
  online: boolean
  loading: boolean
  workflowCount: number
  onRefresh: () => void
}

/** Voice Studio masthead with live local ComfyUI connection state. */
export function VoiceStudioHeader({ online, loading, workflowCount, onRefresh }: Props) {
  return (
    <header className="vs-head">
      <div className="vs-head-copy">
        <span className="page-kicker"><Icon name="wave" size={15} /> VOICE STUDIO</span>
        <h1 className="vs-title">创作音色</h1>
        <p className="vs-subtitle">
          中文普通话、美式英语、英式英语、粤语、日语、韩语，分别创作并取个好记的名字 —— 在本地 ComfyUI 里造出属于你的声音。
        </p>
      </div>
      <div className={`vs-conn${online ? ' is-online' : ''}`}>
        <span className="vs-dot" />
        <div className="vs-conn-copy">
          <strong>
            {online ? 'ComfyUI 已连接' : loading ? '正在连接 ComfyUI…' : 'ComfyUI 未连接'}
          </strong>
          <span>{online ? `${workflowCount} 个可用 TTS 工作流` : '本地服务 · 127.0.0.1:8188'}</span>
        </div>
        <button
          type="button"
          className={`vs-refresh${loading ? ' is-loading' : ''}`}
          disabled={loading}
          aria-label="刷新 ComfyUI 连接"
          title="刷新连接"
          onClick={onRefresh}
        >
          <Icon name="refresh" size={15} />
        </button>
      </div>
    </header>
  )
}

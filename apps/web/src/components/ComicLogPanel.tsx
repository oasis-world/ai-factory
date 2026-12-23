import type { ComicLogEntry } from '../lib/useComicLog'
import '../styles/comic-log.css'
import { Icon } from './Icon'

const LABELS: Record<ComicLogEntry['operation'], string> = {
  'outline-polish': '润色大纲',
  's1-expand': '生成正文',
  's1-regenerate': '重新生成',
  's2-paginate': '生成分页分格',
  's2-regenerate': '重新分页',
  's3-prompts': '生成提示词',
  's3-regenerate': '重生成单格提示词',
  's4-render': '逐格出图',
  's4-regenerate': '重生成单格图片',
  's5-compose': '分页合成',
  's5-export': '导出本页',
  's6-video': '生成视频',
  's6-regenerate': '重生成视频',
  's7-voice': '生成配音',
  's7-mux': '配音合并视频',
}

interface Props {
  logs: ComicLogEntry[]
  onClear: () => void
  onClose: () => void
}

export function ComicLogPanel({ logs, onClear, onClose }: Props) {
  return (
    <div className="comic-modal" role="presentation" onClick={onClose}>
      <section
        className="panel comic-log-panel"
        role="dialog"
        aria-label="模型调用日志"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="preview-head">
          <div>
            <h2 className="panel-title">模型调用日志</h2>
            <p className="panel-hint">本地记录最近 {logs.length} 条 · 最多保留 200 条</p>
          </div>
          <button type="button" className="btn small ghost" onClick={onClose}>关闭</button>
        </div>

        {logs.length === 0 ? (
          <div className="detail-empty">
            <span className="empty-icon"><Icon name="engine" size={28} /></span>
            <p>还没有模型调用记录</p>
            <span>创作本页故事或生成分页后，这里会显示时间、模型、耗时与 token。</span>
          </div>
        ) : (
          <>
            <div className="comic-log-actions">
              <button type="button" className="btn small ghost" onClick={onClear}>清空日志</button>
            </div>
            <div className="comic-log-list">
              {logs.map((entry) => (
                <div key={entry.id} className={`comic-log-row${entry.status === 'error' ? ' failed' : ''}`}>
                  <div className="log-line">
                    <strong>{LABELS[entry.operation]}</strong>
                    <span className="pill status-done">{entry.provider}</span>
                    <span className="log-time">
                      {new Date(entry.at).toLocaleString('zh-CN')}
                    </span>
                  </div>
                  <div className="log-detail">
                    <span>模型：{entry.model}</span>
                    <span>耗时：{(entry.durationMs / 1000).toFixed(1)}s</span>
                    <span>Token：{entry.totalTokens ?? '—'}</span>
                    <span>
                      输入 {entry.inputChars} 字 / 输出 {entry.outputChars} 字
                    </span>
                    {entry.mode && <span>模式：{entry.mode === 'start' ? '开篇' : '续写'}</span>}
                  </div>
                  {entry.error && <p className="log-error">{entry.error}</p>}
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  )
}

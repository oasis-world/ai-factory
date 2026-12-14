import { isConnectorOnline, type ComfyJob } from '../lib/comfyJobs'
import { navigate } from '../lib/router'
import { useConnectorAdmin } from '../lib/useConnectorAdmin'
import '../styles/connector-admin.css'

function ago(iso: string | null): string {
  if (!iso) return '—'
  const seconds = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000))
  if (seconds < 60) return `${seconds} 秒前`
  const minutes = Math.round(seconds / 60)
  return minutes < 60 ? `${minutes} 分钟前` : `${Math.round(minutes / 60)} 小时前`
}

function durationOf(job: ComfyJob): string {
  if (!job.started_at || !job.finished_at) return '—'
  const seconds = Math.round((Date.parse(job.finished_at) - Date.parse(job.started_at)) / 1000)
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`
}

function clock(iso: string | null): string {
  if (!iso) return '—'
  const date = new Date(iso)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

const STATUS_LABEL: Record<ComfyJob['status'], string> = {
  queued: '排队中', running: '运行中', succeeded: '已完成', failed: '失败', cancelled: '已停止',
}

function AdminInner() {
  const admin = useConnectorAdmin()
  const counts = admin.jobs.reduce<Record<string, number>>((acc, job) => {
    acc[job.status] = (acc[job.status] ?? 0) + 1
    return acc
  }, {})

  return (
    <div className="connector-admin">
      <div className="connector-admin-head">
        <div>
          <div className="connector-admin-title">本地连接器管理</div>
          <div className="connector-admin-sub">
            本页仅在本地开发（localhost）可用 · 每 3 秒自动刷新
            {admin.loading ? ' · 加载中…' : ''}
          </div>
        </div>
        <div className="connector-admin-actions">
          <button type="button" className="btn small ghost" onClick={() => navigate('/')}>返回首页</button>
          <button type="button" className="btn small ghost" onClick={() => void admin.refresh()}>刷新</button>
        </div>
      </div>

      {admin.error && <p className="comic-error-inline">{admin.error}</p>}

      <section className="connector-admin-section">
        <div className="connector-admin-section-title">连接器</div>
        {admin.connectors.length === 0 ? (
          <div className="connector-admin-banner">
            还没有连接器上线。在本机仓库根目录运行 <code>npm run connector</code>（先确保本地 ComfyUI 已启动），
            它会同步工作流、持续心跳并领取队列任务。
          </div>
        ) : admin.connectors.map((row) => {
          const online = isConnectorOnline(row)
          return (
            <div className="connector-admin-card" key={row.id}>
              <div className="connector-admin-rowline">
                <span className={`connector-admin-dot${online ? ' online' : ''}`} />
                <strong>{row.id}</strong>
                <span className="connector-admin-badge">{online ? '在线' : '离线'}</span>
                <span className="connector-admin-meta">最后心跳 {ago(row.lastSeenAt)}</span>
              </div>
              <div className="connector-admin-meta">
                ComfyUI {row.comfyOnline ? `已连接${row.comfyVersion ? `（${row.comfyVersion}）` : ''}` : '未连接'}
                {row.workflowsSynced !== undefined ? ` · 已同步 ${row.workflowsSynced} 个工作流` : ''}
                {row.currentJobId ? ` · 当前任务 ${row.currentJobId.slice(0, 8)}…` : ' · 当前空闲'}
              </div>
            </div>
          )
        })}
      </section>

      <section className="connector-admin-section">
        <div className="connector-admin-section-title">
          任务队列
          <span className="connector-admin-meta">
            {' '}排队 {counts.queued ?? 0} · 运行 {counts.running ?? 0} · 完成 {counts.succeeded ?? 0} · 失败 {counts.failed ?? 0} · 停止 {counts.cancelled ?? 0}
          </span>
        </div>
        {admin.jobs.length === 0 ? (
          <p className="connector-admin-empty">队列是空的。在任意端（本地或线上）05 卡切到「连接器」模式生成图片，任务会出现在这里。</p>
        ) : admin.jobs.map((job) => (
          <div className="connector-admin-card" key={job.id}>
            <div className="connector-admin-rowline">
              <span className={`connector-admin-badge ${job.status}`}>{STATUS_LABEL[job.status]}</span>
              <strong>{job.workflow_name}</strong>
              <span className="connector-admin-meta">创建 {clock(job.created_at)} · 用时 {durationOf(job)}</span>
              {job.connector_id && <span className="connector-admin-meta">连接器 {job.connector_id}</span>}
            </div>
            {job.status === 'running' && (
              <div className="connector-admin-progress">
                <div className="connector-admin-progress-fill" style={{ width: `${job.progress}%` }} />
              </div>
            )}
            <p className="connector-admin-prompt">{job.prompt_text || '（无提示词文本）'}</p>
            {job.error && <p className="connector-admin-error">{job.error}</p>}
            <div className="connector-admin-actions">
              {(job.status === 'queued' || job.status === 'running') && (
                <button type="button" className="btn small ghost" onClick={() => void admin.stopJob(job.id)}>
                  {job.status === 'running' ? '停止运行' : '取消排队'}
                </button>
              )}
              {(job.status === 'failed' || job.status === 'cancelled') && (
                <button type="button" className="btn small ghost" onClick={() => void admin.retryJob(job.id)}>
                  重新排队
                </button>
              )}
              {job.status !== 'running' && (
                <button type="button" className="btn small ghost" onClick={() => void admin.deleteJob(job.id)}>
                  删除记录
                </button>
              )}
            </div>
          </div>
        ))}
      </section>
    </div>
  )
}

/**
 * Localhost-only connector admin. The DEV gate splits the page so the
 * polling hook never even mounts in a production (Vercel) build.
 */
export default function ConnectorAdminPage() {
  if (!import.meta.env.DEV) {
    return (
      <div className="connector-admin">
        <p className="connector-admin-empty">
          连接器管理页仅在本地开发模式可用：请在本机运行 npm run dev 后打开 http://localhost:5173/admin。
        </p>
      </div>
    )
  }
  return <AdminInner />
}

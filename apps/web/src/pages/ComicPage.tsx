import { useState } from 'react'
import { Icon } from '../components/Icon'
import { ComicLogPanel } from '../components/ComicLogPanel'
import { ComicPipeline } from '../components/ComicPipeline'
import { RouteLink } from '../components/RouteLink'
import { useComicS1 } from '../lib/useComicS1'
import '../styles/comic.css'

export default function ComicPage() {
  const s1 = useComicS1()
  const [showLogs, setShowLogs] = useState(false)

  return (
    <main className="page-shell comic-shell">
      <header className="page-head">
        <div>
          <RouteLink className="back-link" to="/">
            <Icon name="back" size={16} /> 返回首页
          </RouteLink>
          <div className="page-kicker">Comic Factory · S1 → S4</div>
          <h1 className="page-title">漫画工坊 · 正文、分镜与逐格出图</h1>
          <p className="page-subtitle">
            中文大纲 → 中文小说正文 → 分页分格 → 每格英文图像提示词 → 本机 ComfyUI 逐格出图。
            本地 Ollama 与云端 Gemma 4 共用同一套引擎，每段正文、每页分格、每格提示词与每张图都可编辑、审核、重新生成。
          </p>
        </div>
        <div className="comic-head-actions">
          <span className="hero-badge">S1–S3 · 本地优先</span>
          <button type="button" className="btn small ghost" onClick={() => setShowLogs(true)}>
            查看调用日志
          </button>
        </div>
      </header>

      <ComicPipeline s1={s1} />

      <p className="pipeline-next">
        后续阶段：S5 分页合成 → S6 整册导出（开发中）
      </p>

      {showLogs && (
        <ComicLogPanel logs={s1.logs} onClear={s1.clearLogs} onClose={() => setShowLogs(false)} />
      )}
    </main>
  )
}

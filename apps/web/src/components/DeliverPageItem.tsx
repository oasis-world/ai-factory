import { useEffect, useState } from 'react'
import { composePage, isComposedFresh } from '../lib/comicDeliver'
import type {
  ComicComposedPage, ComicPage, ComicProject,
} from '../lib/comicStore'
import { ImageLightbox } from './ImageLightbox'
import { ItemHead } from './ItemHead'

interface Props {
  project: ComicProject
  page: ComicPage
  missing: number
  ready: boolean
  composed?: ComicComposedPage
  busy: boolean
  onCompose: () => void
  onApprove: () => void
}

function PagePreview({ project, page, composed }: {
  project: ComicProject
  page: ComicPage
  composed?: ComicComposedPage
}) {
  const [url, setUrl] = useState('')
  const [preview, setPreview] = useState(false)
  useEffect(() => {
    let cancelled = false
    const task = composed && isComposedFresh(project, composed)
      ? composePage(project, page, 420)
      : Promise.resolve({ dataUrl: '' })
    void task
      .then((result) => { if (!cancelled) setUrl(result.dataUrl) })
      .catch(() => { if (!cancelled) setUrl('') })
    return () => { cancelled = true }
  }, [project, page, composed])
  return url ? (
    <>
      <button
        type="button"
        className="deliver-page-zoom"
        title="点击放大查看这一页"
        aria-label={`放大第 ${page.index} 页`}
        onClick={() => setPreview(true)}
      >
        <img className="deliver-page-image" src={url} alt={`第 ${page.index} 页合成预览`} />
      </button>
      {preview && (
        <ImageLightbox
          url={url}
          alt={`第 ${page.index} 页合成预览`}
          onClose={() => setPreview(false)}
        />
      )}
    </>
  ) : <div className="deliver-page-empty">尚未生成预览</div>
}

/** One S5 page item: standard collapsible head plus composed-page preview. */
export function DeliverPageItem({
  project, page, missing, ready, composed, busy, onCompose, onApprove,
}: Props) {
  const [expanded, setExpanded] = useState(true)
  const stale = Boolean(composed && !isComposedFresh(project, composed))
  const done = Boolean(composed && !stale)
  return (
    <li className="deliver-page-item">
      <ItemHead
        expanded={expanded}
        onToggle={() => setExpanded((value) => !value)}
        title={<strong>第 {page.index} 页</strong>}
        meta={`${page.panels.length} 格 · 已就绪 ${page.panels.length - missing}${composed ? ` · v${composed.version}` : ''}`}
        status={stale
          ? <span className="pill status-review">图片已更新</span>
          : composed && (
            <span className={`pill status-${composed.status === 'approved' ? 'done' : 'review'}`}>
              {composed.status === 'approved' ? '已通过' : '待审核'}
            </span>
          )}
        actions={
          <>
            <button
              type="button"
              className="btn small ghost"
              disabled={busy || !ready || done}
              onClick={onCompose}
            >
              {done ? '已合成' : '合成此页'}
            </button>
            {done && composed?.status === 'review' && (
              <button type="button" className="btn small" disabled={busy} onClick={onApprove}>
                通过
              </button>
            )}
          </>
        }
      />
      {expanded && (
        <>
          <PagePreview project={project} page={page} composed={composed} />
          {!ready && <p className="deliver-note">还缺 {missing} 格的已通过 S4 图片。</p>}
        </>
      )}
    </li>
  )
}

import { useEffect, useState } from 'react'
import { composePage, isComposedFresh } from '../lib/comicDeliver'
import { imageUrl } from '../lib/comfyClient'
import { getCachedImage } from '../lib/imageCache'
import {
  approvedPageRender, type ComicComposedPage, type ComicPage, type ComicProject,
} from '../lib/comicStore'
import { ImageLightbox } from './ImageLightbox'

interface Props {
  project: ComicProject
  page: ComicPage
  composed?: ComicComposedPage
  /** Page number drawn as a circle inside the thumbnail. */
  pageBadge?: number
  /** Placeholder label while the page has no composed image yet. */
  pendingText?: string
  /** Adds a hover "re-edit" button that opens the editing flow. */
  onEdit?: () => void
  /** Only two page states: finished pages say 再次编辑, the rest 继续创建. */
  completed?: boolean
}

/**
 * Placeholder for a page still being created. Hovering shows a "click to
 * continue" toast; clicking the whole tile opens the later cards.
 */
export function PendingPageThumb({ index, text, onContinue }: {
  index: number
  text: string
  onContinue?: () => void
}) {
  if (!onContinue) {
    return (
      <div className="page-thumb-wrap">
        <div className="deliver-page-zoom page-thumb-pending">
          <span>＋ {text}</span>
          <span className="page-thumb-badge">{index}</span>
        </div>
      </div>
    )
  }
  return (
    <div className="page-thumb-wrap">
      <button
        type="button"
        className="deliver-page-zoom page-thumb-pending page-thumb-pending-button"
        onClick={onContinue}
        aria-label={`继续创建第 ${index} 页`}
      >
        <span>＋ {text}</span>
        <span className="page-thumb-badge">{index}</span>
        <span className="page-thumb-toast">点击继续创建</span>
      </button>
    </div>
  )
}

/** Composed-page thumbnail; click to open the full-size lightbox. */
export function PagePreview({
  project, page, composed, pageBadge, pendingText, onEdit, completed,
}: Props) {
  const [url, setUrl] = useState('')
  const [preview, setPreview] = useState(false)
  useEffect(() => {
    let cancelled = false
    const pageRender = approvedPageRender(project, page)
    const ref = pageRender?.images[0]
    // A whole-page render is already the final page; prefer its local cache.
    const direct = ref ? (getCachedImage(ref) || imageUrl(ref)) : ''
    const task = direct
      ? Promise.resolve({ dataUrl: direct })
      : composed && isComposedFresh(project, composed)
        ? composePage(project, page, 420)
        : Promise.resolve({ dataUrl: '' })
    void task
      .then((result) => { if (!cancelled) setUrl(result.dataUrl) })
      .catch(() => { if (!cancelled) setUrl('') })
    return () => { cancelled = true }
  }, [project, page, composed])

  const editButton = onEdit && (
    <button type="button" className="page-thumb-edit" onClick={onEdit}>
      {completed ? '再次编辑' : '继续创建'}
    </button>
  )

  if (!url) {
    if (!pendingText) return <div className="deliver-page-empty">尚未生成预览</div>
    return (
      <PendingPageThumb
        index={pageBadge ?? page.index}
        text={pendingText}
        onContinue={onEdit}
      />
    )
  }
  return (
    <>
      <div className="page-thumb-wrap">
        <button
          type="button"
          className="deliver-page-zoom"
          title="点击放大查看这一页"
          aria-label={`放大第 ${page.index} 页`}
          onClick={() => setPreview(true)}
        >
          <img className="deliver-page-image" src={url} alt={`第 ${page.index} 页合成预览`} />
          {pageBadge != null && <span className="page-thumb-badge">{pageBadge}</span>}
        </button>
        {editButton}
      </div>
      {preview && (
        <ImageLightbox
          url={url}
          alt={`第 ${page.index} 页合成预览`}
          onClose={() => setPreview(false)}
        />
      )}
    </>
  )
}

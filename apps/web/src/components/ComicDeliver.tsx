import { useEffect, useState } from 'react'
import { isComposedFresh, readyPages } from '../lib/comicDeliver'
import type { ComicProject } from '../lib/comicStore'
import type { ExportFormat } from '../lib/useComicDeliver'
import { Icon } from './Icon'
import { PagePreview } from './PagePreview'

interface Props {
  project: ComicProject | null
  error: string
  busy: boolean
  working: '' | 'compose' | 'export'
  onCompose: (pageId?: string) => void
  onExport: (format: ExportFormat) => void
}

/**
 * S5 body, merged into one flow: the composed page preview on top and the
 * export controls below. Composing is automatic — as soon as every panel
 * image has passed in S4 (and again whenever a source image goes stale) the
 * page is re-assembled, so there is no compose button any more.
 */
export function ComicDeliver({
  project, error, busy, working, onCompose, onExport,
}: Props) {
  const [format, setFormat] = useState<ExportFormat>('pdf')

  // Composing only records image references, so run it in the background and
  // let this effect repeat until every ready page has a fresh composed entry.
  useEffect(() => {
    if (!project || busy || working) return
    const pending = readyPages(project)
      .filter((item) => item.ready && !project.composed.some((entry) =>
        entry.pageId === item.page.id && isComposedFresh(project, entry)))
    if (pending.length > 0) onCompose()
  }, [project, busy, working, onCompose])

  if (!project) {
    return <p className="pipeline-placeholder">请先在第 1 步创建或选择一个漫画项目。</p>
  }

  const pages = readyPages(project)
  const totalPanels = pages.reduce((sum, item) => sum + item.page.panels.length, 0)
  const readyPanels = pages.reduce((sum, item) => sum + item.approved.length, 0)
  const allReady = pages.length > 0 && readyPanels === totalPanels
  const usable = project.composed.filter((item) =>
    item.status === 'approved' && isComposedFresh(project, item)).length

  return (
    <div className="deliver-body">
      {allReady ? (
        <ul className="deliver-page-list">
          {pages.map(({ page }) => (
            <li key={page.id} className="deliver-page-item">
              <PagePreview
                project={project}
                page={page}
                composed={project.composed.find((item) => item.pageId === page.id)}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="comic-warning">
          {pages.length === 0
            ? '还没有分页，请先完成 S2 分页分格。'
            : '还没有全部通过，请在05，06卡片里完成。'}
        </p>
      )}

      <div className="deliver-actions">
        <label className="field-label">
          <select
            aria-label="文件格式"
            value={format}
            disabled={busy}
            onChange={(event) => setFormat(event.target.value as ExportFormat)}
          >
            <option value="pdf">PDF（适合阅读与打印）</option>
            <option value="cbz">CBZ（适合漫画阅读器）</option>
            <option value="png">PNG（单张高清图片）</option>
          </select>
        </label>
        <button
          type="button"
          className="btn small"
          disabled={busy || usable === 0}
          onClick={() => onExport(format)}
        >
          {working === 'export' ? '导出中…' : '导出本页文件'}
        </button>
      </div>

      {error && <p className="comic-error-inline">{error}</p>}

      {project.exports.length > 0 && (
        <ul className="deliver-export-list">
          {project.exports.slice(0, 8).map((record) => (
            <li key={record.id}>
              <Icon name="check" size={14} />
              {record.format.toUpperCase()} · {record.pages} 页 ·
              {(record.size / 1024).toFixed(0)} KB ·
              {new Date(record.createdAt).toLocaleString('zh-CN')}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

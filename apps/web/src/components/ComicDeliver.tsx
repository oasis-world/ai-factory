import { useState } from 'react'
import { isComposedFresh, readyPages } from '../lib/comicDeliver'
import type { ComicProject } from '../lib/comicStore'
import type { ExportFormat } from '../lib/useComicDeliver'
import { DeliverPageItem } from './DeliverPageItem'
import { Icon } from './Icon'
import { RenderSection as CardSection } from './RenderSection'

interface Props {
  project: ComicProject | null
  error: string
  busy: boolean
  working: '' | 'compose' | 'export'
  onCompose: (pageId?: string) => void
  onApprove: (id: string) => void
  onExport: (format: ExportFormat) => void
}

/** S5 card body: compose this page first, then export it as PDF / CBZ. */
export function ComicDeliver({
  project, error, busy, working, onCompose, onApprove, onExport,
}: Props) {
  const [section, setSection] = useState<'compose' | 'export' | ''>('')
  const [format, setFormat] = useState<ExportFormat>('pdf')
  if (!project) {
    return <p className="pipeline-placeholder">请先在第 1 步创建或选择一个漫画项目。</p>
  }

  const pages = readyPages(project)
  const ready = pages.filter((item) => item.ready).length
  const approved = project.composed.filter((item) => item.status === 'approved').length
  const usable = project.composed.filter((item) =>
    item.status === 'approved' && isComposedFresh(project, item)).length
  const allComposed = ready > 0 && pages.filter((item) => item.ready)
    .every((item) => project.composed.some((entry) =>
      entry.pageId === item.page.id && isComposedFresh(project, entry)))
  const showError = section === working || (section && working === '')

  return (
    <div className="deliver-body">
      <p className="deliver-summary">
        S5 = 分页合成 + 导出本页 · 出图就绪 {ready}/{pages.length} 页 ·
        已合成 {project.composed.length} 页（通过 {approved}）· 可导出 {usable} 页
      </p>

      <CardSection title="① 分页合成" hint="把每格已通过的图拼成整页">
        <div className="deliver-actions">
          <button
            type="button"
            className="btn small"
            disabled={busy || ready === 0 || allComposed}
            onClick={() => { setSection('compose'); onCompose() }}
          >
            {allComposed ? '全部就绪页已合成' : working === 'compose' ? '合成中…' : '合成全部就绪页'}
          </button>
          <span className="deliver-note">每格都要有一张已通过的 S4 图片；整页按版式排列，图片完整显示不裁切，格子之间留白线</span>
        </div>
        {showError && section === 'compose' && error && (
          <p className="comic-error-inline">{error}</p>
        )}
        {pages.length === 0 ? (
          <p className="deliver-note">还没有分页，请先完成 S2 分页分格。</p>
        ) : (
          <ul className="deliver-page-list">
            {pages.map(({ page, missing, ready: isReady }) => (
              <DeliverPageItem
                key={page.id}
                project={project}
                page={page}
                missing={missing}
                ready={isReady}
                composed={project.composed.find((item) => item.pageId === page.id)}
                busy={busy}
                onCompose={() => { setSection('compose'); onCompose(page.id) }}
                onApprove={() => {
                  const entry = project.composed.find((item) => item.pageId === page.id)
                  if (entry) onApprove(entry.id)
                }}
              />
            ))}
          </ul>
        )}
      </CardSection>

      <CardSection title="② 导出本页" hint="把已通过的这一页导出成 PDF / CBZ" defaultOpen={false}>
        <div className="deliver-actions">
          <label className="field-label">
            文件格式
            <select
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
            onClick={() => { setSection('export'); onExport(format) }}
          >
            {working === 'export' ? '导出中…' : '导出本页文件'}
          </button>
        </div>
        {showError && section === 'export' && error && (
          <p className="comic-error-inline">{error}</p>
        )}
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
      </CardSection>
    </div>
  )
}

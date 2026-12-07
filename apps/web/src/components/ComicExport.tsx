import { useState } from 'react'
import { pageExportable } from '../lib/comicDeliver'
import type { ComicProject } from '../lib/comicStore'
import type { ExportFormat } from '../lib/useComicExport'

interface Props {
  project: ComicProject | null
  busy: boolean
  working: boolean
  error: string
  onExport: (format: ExportFormat) => void
}

/** Export section merged into card 06: whole pages → PDF / CBZ / PNG. */
export function ComicExport({ project, busy, working, error, onExport }: Props) {
  const [format, setFormat] = useState<ExportFormat>('pdf')
  if (!project) return null

  const exportable = project.pages.some((page) => pageExportable(project, page))

  return (
    <div className="deliver-body">
      <div className="deliver-actions">
        <label className="field-label">
          <select
            aria-label="文件格式"
            value={format}
            disabled={busy || working}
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
          disabled={busy || working || !exportable}
          onClick={() => onExport(format)}
        >
          {working ? '导出中…' : '导出本页文件'}
        </button>
      </div>

      {error && <p className="comic-error-inline">{error}</p>}

      {project.exports.length === 0 && (
        <p className="deliver-note">审核通过整页漫画后即可导出；旧页面会沿用逐格合成的结果。</p>
      )}
    </div>
  )
}

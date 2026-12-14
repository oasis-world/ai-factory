import { useState } from 'react'
import { pageExportable } from '../lib/comicDeliver'
import { latestPageRender, type ComicProject } from '../lib/comicStore'
import { isSupabaseConfigured } from '../lib/supabaseConfig'
import { useComicPublish } from '../lib/useComicPublish'
import type { ExportFormat } from '../lib/useComicExport'
import { PublishCelebration } from './PublishCelebration'

interface Props {
  project: ComicProject | null
  busy: boolean
  working: boolean
  error: string
  onExport: (format: ExportFormat) => void
  onStartNewPage: () => void
}

/** Export row merged into the 05 card's render flow: PDF / CBZ / PNG. */
export function ComicExport({ project, busy, working, error, onExport, onStartNewPage }: Props) {
  const [format, setFormat] = useState<ExportFormat>('pdf')
  const [celebrating, setCelebrating] = useState(false)
  const { publishing, note, publish } = useComicPublish()
  if (!project) return null

  const exportable = project.pages.some((page) => pageExportable(project, page))
  // A regenerated/replaced image awaiting 下一步 hides the whole row —
  // format select, export and publish alike — even though the previous
  // formal render still exists underneath. Approving the newest candidate
  // (or discarding it on reload) brings the row back.
  const hasPendingCandidate = project.pages.some((page) => {
    const latest = latestPageRender(project, page)
    return Boolean(latest && latest.status !== 'approved')
  })
  // 续写投稿项目：同一位置改成投稿，不直接发布成另一本同名漫画。
  const isContribution = Boolean(project.contributionFor)

  const doPublish = async () => {
    if (await publish(project)) setCelebrating(true)
  }

  return (
    <div className="deliver-body">
      {/* Hidden instead of disabled when nothing is exportable yet, or when
          the newest image is still awaiting approval in card 05. */}
      {exportable && !hasPendingCandidate && (
      <div className="deliver-actions">
        <label className="field-label">
          <select
            aria-label="文件格式"
            value={format}
            disabled={busy || working}
            onChange={(event) => setFormat(event.target.value as ExportFormat)}
          >
            <option value="pdf">PDF</option>
            <option value="cbz">CBZ</option>
            <option value="png">PNG</option>
          </select>
        </label>
        <button
          type="button"
          className="btn small"
          disabled={busy || working || !exportable}
          onClick={() => onExport(format)}
        >
          {working ? '导出中…' : '导出'}
        </button>
        {isSupabaseConfigured() && (
          <button
            type="button"
            className="btn small publish-btn"
            disabled={busy || working || publishing || !exportable}
            onClick={() => void doPublish()}
          >
            {publishing
              ? (isContribution ? '投稿中…' : '发布中…')
              : (isContribution ? '投稿到社区' : '发布到广场')}
          </button>
        )}
      </div>
      )}

      {error && <p className="comic-error-inline">{error}</p>}
      {note && <p className="deliver-note">{note}</p>}
      {celebrating && (
        <PublishCelebration
          contribution={isContribution}
          onStartNewPage={() => { setCelebrating(false); onStartNewPage() }}
          onClose={() => setCelebrating(false)}
        />
      )}
    </div>
  )
}

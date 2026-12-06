import { useState } from 'react'
import type { ComicJob } from '../lib/comicJobs'
import type { ComicProject } from '../lib/comicStore'
import '../styles/comic-jobs.css'

interface Props {
  jobs: ComicJob[]
  projects: ComicProject[]
  recovering: boolean
  onResume: (job: ComicJob) => void
  onDismiss: (job: ComicJob) => void
}

/** Generations interrupted by a reload: auto-recovered ComfyUI jobs or retry. */
export function PendingJobs({ jobs, projects, recovering, onResume, onDismiss }: Props) {
  // Hiding a ComfyUI notice must not drop its job: the server result is still
  // being fetched in the background and will be written back automatically.
  const [hidden, setHidden] = useState<Set<string>>(() => new Set())
  if (!jobs.length) return null
  return (
    <div className="comic-pending-jobs">
      <strong>未完成的生成任务</strong>
      {jobs.filter((job) => !hidden.has(job.id)).map((job) => {
        const project = projects.find((item) => item.id === job.projectId)
        const waiting = recovering && job.kind === 'comfy' && !!job.promptId
        return (
          <div key={job.id} className="pending-job-row">
            <span>
              {project ? `「${project.title}」` : '已删除项目'} · {job.label}
              <em>{waiting ? ' — 正在从 ComfyUI 取回结果…' : ' — 刷新后中断，可继续生成'}</em>
            </span>
            {!waiting && (
              <button type="button" className="btn small" onClick={() => onResume(job)}>
                继续生成
              </button>
            )}
            <button
              type="button"
              className="btn small ghost"
              onClick={() => waiting
                ? setHidden((prev) => new Set(prev).add(job.id))
                : onDismiss(job)}
            >
              {waiting ? '收起' : '忽略'}
            </button>
          </div>
        )
      })}
    </div>
  )
}

/** Which Story Studio stages are still running for one local article card. */

import { loadCoverJob, saveCoverJob } from './storyCoverJob'
import {
  clearStageJob, listStageJobs, STORY_STAGE_LABELS, type StoryStageJob,
} from './storyStageJobs'

export interface StoryActivity {
  label: string
  count: number
}

const ORDER: Array<StoryStageJob['kind'] | 'cover'> = [
  'fetch', 'analyze', 'cover', 'images', 'video', 'voice', 'mux',
]

function jobLabel(job: StoryStageJob): string {
  if (job.kind === 'voice' && job.progress?.stage) return job.progress.stage
  return job.label || STORY_STAGE_LABELS[job.kind]
}

export function storyActivityOf(articleId: string): StoryActivity | null {
  if (!articleId) return null
  const items: Array<{ kind: StoryStageJob['kind'] | 'cover'; label: string }> = []
  const stageJobs = listStageJobs().filter((job) => job.articleId === articleId)
  for (const kind of ORDER) {
    if (kind === 'cover') {
      const cover = loadCoverJob(articleId)
      if (cover) items.push({
        kind,
        label: cover.phase === 'desktop' ? '绘制电脑版封面中' : '绘制手机版封面中',
      })
      continue
    }
    const job = stageJobs.find((entry) => entry.kind === kind)
    if (job) items.push({ kind, label: jobLabel(job) })
  }
  if (!items.length) return null
  return { label: items[0].label, count: items.length }
}

export function storyActivityLabel(articleId: string): string {
  return storyActivityOf(articleId)?.label ?? ''
}

export function clearArticleJobs(articleId: string): void {
  if (!articleId) return
  saveCoverJob(articleId, null)
  for (const job of listStageJobs()) {
    if (job.articleId === articleId) clearStageJob(job.articleId, job.kind)
  }
}

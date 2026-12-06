import { useCallback } from 'react'
import type { ArtisticStyle } from '@prompt-types'
import type { ComicJob } from './comicJobs'
import type { ComicProject } from './comicStore'

interface Props {
  projects: ComicProject[]
  setSelectedId: (id: string) => void
  generate: (project: ComicProject) => void
  regenerateStory: (project: ComicProject, segmentId: string) => void
  s2: {
    generatePages: (project: ComicProject, layout: string) => void
    regeneratePages: (project: ComicProject, layout: string) => void
  }
  s3: {
    generatePrompts: (project: ComicProject, style: ArtisticStyle) => void
    regeneratePrompt: (project: ComicProject, panelId: string, style: ArtisticStyle) => void
    regenerateEnglishFromChinese: (projectId: string, promptId: string) => void
  }
  s4: {
    renderAll: (project: ComicProject, force?: boolean) => void
    renderPanel: (project: ComicProject, panelId: string) => void
  }
  dismissJob: (id: string) => void
}

/** Re-run a text generation that was interrupted by a reload. */
export function useComicJobResume({
  projects, setSelectedId, generate, regenerateStory, s2, s3, s4, dismissJob,
}: Props) {
  return useCallback((job: ComicJob) => {
    const project = projects.find((item) => item.id === job.projectId)
    if (!project) { dismissJob(job.id); return }
    setSelectedId(job.projectId)
    let detail: { segmentId?: string; promptId?: string; panelId?: string; layout?: string } = {}
    try { detail = JSON.parse(job.detail ?? '{}') } catch { /* corrupt job input */ }
    const style = (project.style ?? 'western-comic') as ArtisticStyle
    switch (job.operation) {
      case 's1-expand': void generate(project); break
      case 's1-regenerate':
        void regenerateStory(project, detail.segmentId ?? project.segments[0]?.id ?? '')
        break
      case 's2-paginate': void s2.generatePages(project, detail.layout ?? 'grid4'); break
      case 's2-regenerate':
        void s2.regeneratePages(project, detail.layout ?? project.pages[0]?.layout ?? 'grid4')
        break
      case 's3-prompts': void s3.generatePrompts(project, style); break
      case 's3-regenerate':
        if (detail.promptId) void s3.regenerateEnglishFromChinese(project.id, detail.promptId)
        else void s3.regeneratePrompt(project, detail.panelId ?? '', style)
        break
      case 's4-render': void s4.renderAll(project); break
      case 's4-regenerate':
        if (detail.panelId) void s4.renderPanel(project, detail.panelId)
        else void s4.renderAll(project)
        break
      default: break
    }
    dismissJob(job.id)
  }, [projects, setSelectedId, generate, regenerateStory, s2, s3, s4, dismissJob])
}

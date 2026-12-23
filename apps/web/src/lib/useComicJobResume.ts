import { useCallback } from 'react'
import type { ComicJob } from './comicJobs'
import type { ComicProject } from './comicStore'
import type { VoiceRenderOptions } from './useComicVoice'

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
    generatePrompts: (project: ComicProject) => void
    regeneratePrompt: (project: ComicProject, panelId: string) => void
    regenerateEnglishFromChinese: (projectId: string, promptId: string) => void
  }
  s4: {
    renderPage: (project: ComicProject) => void
  }
  s6: {
    renderVideo: (
      project: ComicProject, motionPrompt: string,
      settings: { width: number; height: number; durationSec: number },
    ) => void
  }
  s7: {
    renderVoice: (project: ComicProject, options: VoiceRenderOptions) => void
    muxVoiceover: (project: ComicProject) => void
  }
  dismissJob: (id: string) => void
}

/** Re-run a text generation that was interrupted by a reload. */
export function useComicJobResume({
  projects, setSelectedId, generate, regenerateStory, s2, s3, s4, s6, s7, dismissJob,
}: Props) {
  return useCallback((job: ComicJob) => {
    const project = projects.find((item) => item.id === job.projectId)
    if (!project) { dismissJob(job.id); return }
    setSelectedId(job.projectId)
    let detail: {
      segmentId?: string; promptId?: string; panelId?: string; layout?: string
      width?: number; height?: number; durationSec?: number; voiceId?: string
      speaker?: string; voiceDescription?: string; instruct?: string
    } = {}
    try { detail = JSON.parse(job.detail ?? '{}') } catch { /* corrupt job input */ }
    switch (job.operation) {
      case 's1-expand': void generate(project); break
      case 's1-regenerate':
        void regenerateStory(project, detail.segmentId ?? project.segments[0]?.id ?? '')
        break
      // TEMP: default one page / one panel while card 04 is hidden.
      case 's2-paginate': void s2.generatePages(project, detail.layout ?? 'single'); break
      case 's2-regenerate':
        void s2.regeneratePages(project, detail.layout ?? project.pages[0]?.layout ?? 'single')
        break
      case 's3-prompts': void s3.generatePrompts(project); break
      case 's3-regenerate':
        if (detail.promptId) void s3.regenerateEnglishFromChinese(project.id, detail.promptId)
        else void s3.regeneratePrompt(project, detail.panelId ?? '')
        break
      case 's4-render':
      case 's4-regenerate': void s4.renderPage(project); break
      case 's6-video':
      case 's6-regenerate':
        s6.renderVideo(project, job.promptText ?? '', {
          width: detail.width ?? 1280,
          height: detail.height ?? 720,
          durationSec: detail.durationSec ?? 5,
        })
        break
      // A custom uploaded reference cannot be resumed; preset voices can.
      case 's7-voice':
        s7.renderVoice(project, {
          text: job.promptText ?? '',
          voiceId: detail.voiceId ?? '',
          referenceFile: null,
          speaker: detail.speaker ?? '',
          voiceDescription: detail.voiceDescription ?? '',
          instruct: detail.instruct ?? '',
        })
        break
      case 's7-mux': s7.muxVoiceover(project); break
      default: break
    }
    dismissJob(job.id)
  }, [projects, setSelectedId, generate, regenerateStory, s2, s3, s4, s6, s7, dismissJob])
}

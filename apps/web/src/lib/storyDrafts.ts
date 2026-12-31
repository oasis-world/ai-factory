/** Persist a Story project as soon as extraction starts so progress survives navigation. */

import {
  loadStoryProjects, saveActiveStoryId, saveStoryProjects, upsertStoryProject,
  type StoryProjectRecord, type StoryWorkspaceSnapshot,
} from './storyStore'
import type {
  StoryAnalysis, StoryAnalyzeMode, StoryMode, StoryPageData,
} from './storyTypes'

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

export function blankAnalysis(page: StoryPageData, analyzeMode: StoryAnalyzeMode): StoryAnalysis {
  return {
    title: page.title,
    summary: '',
    narration: '',
    keywords: [],
    imageCaptions: [],
    analyzeMode,
  }
}

/** A new URL gets an immediate local card while the page is being fetched. */
export function ensureStoryDraft(url: string, mode: StoryMode, analyzeMode: StoryAnalyzeMode): void {
  const id = url.trim()
  if (!id) return
  const projects = loadStoryProjects()
  const existing = projects.find((item) => item.id === id)
  if (!existing) {
    const host = hostOf(id)
    const page: StoryPageData = {
      url: id, title: host || id, description: '', text: '', images: [], siteName: host,
    }
    const snapshot: StoryWorkspaceSnapshot = {
      page, analysis: blankAnalysis(page, analyzeMode), mode, analyzeMode,
      narration: '', coverImage: null, styleResults: {}, activeStyleId: '',
      videoClips: [], activeVideoId: '', voiceClips: [], activeVoiceId: '', finalClip: null,
    }
    saveStoryProjects(upsertStoryProject(projects, snapshot))
  }
  saveActiveStoryId(id)
}

/** Keep the extracted page + existing assets before AI analysis has finished. */
export function saveExtractedStoryPage(
  page: StoryPageData, mode: StoryMode, analyzeMode: StoryAnalyzeMode, previousId?: string,
): void {
  const projects = loadStoryProjects()
  const existing = projects.find((item) => item.id === page.url)
    ?? (previousId ? projects.find((item) => item.id === previousId) : undefined)
  const now = Date.now()
  const record: StoryProjectRecord = {
    id: page.url,
    url: page.url,
    page,
    analysis: existing?.analysis ?? blankAnalysis(page, analyzeMode),
    mode,
    analyzeMode,
    narration: existing?.narration ?? '',
    coverImage: existing?.coverImage ?? null,
    styleResults: existing?.styleResults ?? {},
    activeStyleId: existing?.activeStyleId ?? '',
    videoClips: existing?.videoClips ?? [],
    activeVideoId: existing?.activeVideoId ?? '',
    voiceClips: existing?.voiceClips ?? [],
    activeVoiceId: existing?.activeVoiceId ?? '',
    finalClip: existing?.finalClip ?? null,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  }
  const next = [record, ...projects.filter((item) => item.id !== page.url && item.id !== previousId)]
  saveStoryProjects(next)
  saveActiveStoryId(page.url)
}

import { readJson, STORAGE_KEYS, writeJson } from './storage'
import type { StoryCoverImage } from './storyCoverPrompt'
import type {
  StoryAnalysis, StoryAnalyzeMode, StoryAudioClip, StoryFinalClip, StoryMode,
  StoryPageData, StoryStyleImage, StoryVideoClip,
} from './storyTypes'

const MAX_PROJECTS = 24

/** Everything needed to resume one analyzed page after a reload. */
export interface StoryProjectRecord {
  id: string
  url: string
  page: StoryPageData
  analysis: StoryAnalysis
  mode: StoryMode
  analyzeMode: StoryAnalyzeMode
  narration: string
  coverImage: StoryCoverImage | null
  styleResults: Record<string, StoryStyleImage[]>
  activeStyleId: string
  videoClips: StoryVideoClip[]
  activeVideoId: string
  voiceClips: StoryAudioClip[]
  activeVoiceId: string
  finalClip: StoryFinalClip | null
  createdAt: number
  updatedAt: number
}

export type StoryWorkspaceSnapshot = Pick<StoryProjectRecord,
  'page' | 'analysis' | 'mode' | 'analyzeMode' | 'narration' | 'coverImage'
  | 'styleResults' | 'activeStyleId' | 'videoClips' | 'activeVideoId'
  | 'voiceClips' | 'activeVoiceId' | 'finalClip'>

function isRecord(value: unknown): value is StoryProjectRecord {
  if (!value || typeof value !== 'object') return false
  const record = value as Partial<StoryProjectRecord>
  return typeof record.id === 'string'
    && !!record.page && typeof record.page.url === 'string'
    && !!record.analysis && typeof record.analysis.narration === 'string'
}

function normalize(record: StoryProjectRecord): StoryProjectRecord {
  const images = Array.isArray(record.page.images) ? record.page.images : []
  return {
    ...record,
    page: {
      ...record.page,
      images: images.map((image, index) => ({
        id: image.id || `img-${index}`,
        src: image.src,
        alt: image.alt ?? '',
        originalIndex: typeof image.originalIndex === 'number' ? image.originalIndex : index,
      })),
    },
    createdAt: typeof record.createdAt === 'number' ? record.createdAt : (record.updatedAt || Date.now()),
    mode: record.mode === 'book' ? 'book' : 'video',
    analyzeMode: record.analyzeMode === 'original' || record.analysis?.analyzeMode === 'original'
      ? 'original' : 'verbatim',
    narration: typeof record.narration === 'string' ? record.narration : record.analysis.narration,
    coverImage: record.coverImage ?? null,
    styleResults: record.styleResults && typeof record.styleResults === 'object'
      ? record.styleResults : {},
    activeStyleId: record.activeStyleId ?? '',
    videoClips: Array.isArray(record.videoClips) ? record.videoClips : [],
    activeVideoId: record.activeVideoId ?? '',
    voiceClips: Array.isArray(record.voiceClips) ? record.voiceClips : [],
    activeVoiceId: record.activeVoiceId ?? '',
    finalClip: record.finalClip ?? null,
  }
}

export function loadStoryProjects(): StoryProjectRecord[] {
  const raw = readJson<unknown>(STORAGE_KEYS.storyProjects, [])
  if (!Array.isArray(raw)) return []
  return raw
    .filter(isRecord)
    .map(normalize)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, MAX_PROJECTS)
}

export function saveStoryProjects(projects: StoryProjectRecord[]): void {
  writeJson(STORAGE_KEYS.storyProjects, projects.slice(0, MAX_PROJECTS))
}

/** Insert a new project at the top, or update in place without changing list order. */
export function upsertStoryProject(
  projects: StoryProjectRecord[],
  snapshot: StoryWorkspaceSnapshot,
): StoryProjectRecord[] {
  const now = Date.now()
  const id = snapshot.page.url
  const existing = projects.find((item) => item.id === id)
  const record: StoryProjectRecord = {
    ...snapshot,
    id,
    url: snapshot.page.url,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  }
  const next = existing
    ? projects.map((item) => item.id === id ? record : item)
    : [record, ...projects]
  saveStoryProjects(next.slice(0, MAX_PROJECTS))
  return next.slice(0, MAX_PROJECTS)
}

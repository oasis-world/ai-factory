import type { ComfyOutputImage } from './comfyTypes'
import type { StoryAudioVersion, StoryNarrationOptions } from './storyTypes'
import type { VoiceLanguage } from './voiceLanguages'
import { coverImageFor, isDesktopScreen } from './storyCoverVariant'
import type { StoryCoverImage } from './storyCoverPrompt'
import type { StoryFeedBook } from './storyFeedTypes'
import { getSupabaseClient } from './supabaseClient'
import { isSupabaseConfigured } from './supabaseConfig'

export interface CloudVersion {
  id: string
  language: string | null
  text: string
  voiceLabel: string
  audioFormat: string | null
  narrationOptions?: StoryNarrationOptions
  rating?: number
  audio_path: string
  filename: string
}

export interface CloudStoryBookRow {
  id: string
  title: string
  url: string
  site_name: string
  narration: string
  cover_path: string | null
  cover_desktop_path: string | null
  versions: CloudVersion[]
  created_at: string
}

function rowToFeedBook(
  row: CloudStoryBookRow, desktop: boolean, publicUrlOf: (path: string) => string,
): StoryFeedBook | null {
  const versions: StoryAudioVersion[] = (row.versions ?? []).map((item) => ({
    id: item.id, language: (item.language ?? undefined) as VoiceLanguage | undefined, text: item.text,
    voiceLabel: item.voiceLabel, audioFormat: item.audioFormat ?? undefined,
    narrationOptions: item.narrationOptions, rating: item.rating,
    audio: { filename: item.filename || `${item.id}.mp3`, subfolder: '', type: 'output', dataUrl: publicUrlOf(item.audio_path) },
  }))
  if (!versions.length) return null
  const image = row.cover_path ? toImage(publicUrlOf(row.cover_path), 'cover.jpg') : null
  const desktopImage = row.cover_desktop_path
    ? toImage(publicUrlOf(row.cover_desktop_path), 'cover-desktop.jpg') : null
  const cover: StoryCoverImage | null = image ? {
    id: row.id, image, desktopImage, styleId: 'picture-book', styleLabel: '云端封面',
    prompt: '', idea: '', createdAt: Date.parse(row.created_at) || 0, durationMs: 0,
  } : null
  return {
    id: row.id, title: row.title, url: row.url || row.id, siteName: row.site_name || '',
    versions, activeVersionId: versions[0]?.id ?? '',
    cover: coverImageFor(cover, desktop), createdAt: Date.parse(row.created_at) || 0,
  }
}

function toImage(url: string, filename: string): ComfyOutputImage {
  return { filename, subfolder: '', type: 'output', dataUrl: url }
}

/** Read public cloud storybooks so phones and deployed sites can play them. */
export async function loadCloudStoryBooks(desktop = isDesktopScreen()): Promise<StoryFeedBook[]> {
  if (!isSupabaseConfigured()) return []
  const client = await getSupabaseClient()
  const { data, error } = await client.from('story_books')
    .select('*').order('created_at', { ascending: false }).limit(24)
  if (error || !data) return []
  const urlOf = (path: string) => client.storage.from('story-books').getPublicUrl(path).data.publicUrl
  return (data as CloudStoryBookRow[])
    .map((row) => rowToFeedBook(row, desktop, urlOf))
    .filter((book): book is StoryFeedBook => book !== null)
}

/** Fetch one shared storybook even if it falls outside the recent-24 feed. */
export async function loadCloudStoryBookById(
  id: string, desktop = isDesktopScreen(),
): Promise<StoryFeedBook | null> {
  if (!isSupabaseConfigured() || !id) return null
  const client = await getSupabaseClient()
  const { data, error } = await client.from('story_books').select('*').eq('id', id).maybeSingle()
  if (error || !data) return null
  const urlOf = (path: string) => client.storage.from('story-books').getPublicUrl(path).data.publicUrl
  return rowToFeedBook(data as CloudStoryBookRow, desktop, urlOf)
}

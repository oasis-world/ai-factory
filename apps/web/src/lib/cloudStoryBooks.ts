import { audioUrl } from './comfyAudio'
import { imageUrl } from './comfyClient'
import { ensureCloudUserId } from './cloudAuth'
import type { ComfyOutputImage } from './comfyTypes'
import { coverImageFor, isDesktopScreen } from './storyCoverVariant'
import { compressCoverImage } from './storyImageCompress'
import type { StoryCoverImage } from './storyCoverPrompt'
import type { StoryAudioVersion } from './storyTypes'
import type { VoiceLanguage } from './voiceLanguages'
import type { StoryFeedBook } from './storyFeedTypes'
import { getSupabaseClient } from './supabaseClient'
import { isSupabaseConfigured } from './supabaseConfig'

export const STORY_BOOKS_BUCKET = 'story-books'
export const STORY_BOOKS_UPDATED_EVENT = 'ai-factory:story-books-updated'

interface CloudVersion {
  id: string
  language: string | null
  text: string
  voiceLabel: string
  audioFormat: string | null
  audio_path: string
  filename: string
}

interface CloudStoryBookRow {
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

export interface StoryBookUploadInput {
  id: string
  title: string
  url: string
  siteName: string
  narration: string
  cover?: StoryCoverImage | null
  versions: StoryAudioVersion[]
}

function hashText(text: string): string {
  let hash = 5381
  for (let i = 0; i < text.length; i += 1) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0
  return hash.toString(36)
}

function publicUrl(client: Awaited<ReturnType<typeof getSupabaseClient>>, path: string): string {
  return client.storage.from(STORY_BOOKS_BUCKET).getPublicUrl(path).data.publicUrl
}

async function fetchBlob(url: string): Promise<Blob> {
  const response = await fetch(url)
  if (!response.ok) throw new Error('读取本地配音或封面失败，请确认 ComfyUI 仍在运行。')
  return response.blob()
}

async function uploadBlob(
  client: Awaited<ReturnType<typeof getSupabaseClient>>, path: string, blob: Blob,
): Promise<string> {
  const { error } = await client.storage.from(STORY_BOOKS_BUCKET)
    .upload(path, blob, { upsert: true, contentType: blob.type || undefined })
  if (error) throw error
  return path
}

async function uploadCover(
  client: Awaited<ReturnType<typeof getSupabaseClient>>,
  ownerId: string, key: string, image: ComfyOutputImage | null | undefined, name: string,
): Promise<string | null> {
  if (!image) return null
  try {
    const compressed = await compressCoverImage(image)
    return await uploadBlob(client, `${ownerId}/${key}/${name}.jpg`, compressed.blob)
  } catch {
    try {
      const ext = /\.png$/i.test(image.filename) ? 'png' : 'jpg'
      return await uploadBlob(client, `${ownerId}/${key}/${name}.${ext}`, await fetchBlob(imageUrl(image)))
    } catch { return null }
  }
}

function toImage(url: string, filename: string): ComfyOutputImage {
  return { filename, subfolder: '', type: 'output', dataUrl: url }
}

function friendlyError(cause: unknown): string {
  const raw = cause instanceof Error ? cause.message
    : cause && typeof cause === 'object' && 'message' in cause
      ? String((cause as { message: unknown }).message) : String(cause)
  if (/story_books|schema cache|PGRST205|Could not find the table/i.test(raw)) {
    return '云端故事书表还没创建：请在 Supabase SQL Editor 运行本仓库 supabase/schema.sql 后重试。'
  }
  if (/story-books|bucket/i.test(raw)) {
    return '云端故事书存储桶还没创建：请运行 supabase/schema.sql 后重试。'
  }
  if (/anonymous/i.test(raw)) return '共享项目未开启匿名登录：请在 Supabase Authentication 启用 Anonymous sign-ins。'
  if (/row-level security|RLS|policy/i.test(raw)) return '云端权限不足，请确认已运行最新版 supabase/schema.sql。'
  return raw
}

/** Upload cover + every language narration to Supabase for cloud / mobile playback. */
export async function uploadStoryBookToCloud(input: StoryBookUploadInput): Promise<number> {
  if (!isSupabaseConfigured()) throw new Error('未配置云端 Supabase（.env.local 的 VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY）。')
  if (!input.versions.length) throw new Error('还没有生成配音，请先生成有声故事书。')
  try {
    const client = await getSupabaseClient()
    const ownerId = await ensureCloudUserId()
    const key = hashText(input.id)
    const coverPath = await uploadCover(client, ownerId, key, input.cover?.image, 'cover')
    const desktopPath = await uploadCover(client, ownerId, key, input.cover?.desktopImage, 'cover-desktop')
    const versions: CloudVersion[] = []
    for (const version of input.versions) {
      const blob = await fetchBlob(audioUrl(version.audio))
      const ext = /\.wav$/i.test(version.audio.filename) ? 'wav'
        : /\.m4a$/i.test(version.audio.filename) ? 'm4a'
          : /\.opus$/i.test(version.audio.filename) ? 'opus'
            : /\.ogg$/i.test(version.audio.filename) ? 'ogg' : 'mp3'
      const path = `${ownerId}/${key}/${hashText(version.id)}.${ext}`
      await uploadBlob(client, path, blob)
      versions.push({
        id: version.id, language: version.language ?? null, text: version.text,
        voiceLabel: version.voiceLabel, audioFormat: version.audioFormat ?? null,
        audio_path: path, filename: version.audio.filename,
      })
    }
    const { error } = await client.from('story_books').upsert({
      id: input.id, owner_id: ownerId, title: input.title.slice(0, 300),
      url: input.url, site_name: input.siteName, narration: input.narration,
      cover_path: coverPath, cover_desktop_path: desktopPath, versions,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'id' })
    if (error) throw error
    window.dispatchEvent(new CustomEvent(STORY_BOOKS_UPDATED_EVENT))
    return versions.length
  } catch (cause) {
    throw new Error(friendlyError(cause), { cause })
  }
}

/** Read public cloud storybooks so phones and deployed sites can play them. */
export async function loadCloudStoryBooks(desktop = isDesktopScreen()): Promise<StoryFeedBook[]> {
  if (!isSupabaseConfigured()) return []
  const client = await getSupabaseClient()
  const { data, error } = await client.from('story_books')
    .select('*').order('created_at', { ascending: false }).limit(24)
  if (error || !data) return []
  return (data as CloudStoryBookRow[]).map((row) => {
    const versions: StoryAudioVersion[] = (row.versions ?? []).map((item) => ({
      id: item.id, language: (item.language ?? undefined) as VoiceLanguage | undefined, text: item.text,
      voiceLabel: item.voiceLabel, audioFormat: item.audioFormat ?? undefined,
      audio: { filename: item.filename || `${item.id}.mp3`, subfolder: '', type: 'output', dataUrl: publicUrl(client, item.audio_path) },
    }))
    const image = row.cover_path ? toImage(publicUrl(client, row.cover_path), 'cover.jpg') : null
    const desktopImage = row.cover_desktop_path
      ? toImage(publicUrl(client, row.cover_desktop_path), 'cover-desktop.jpg') : null
    const cover: StoryCoverImage | null = image ? {
      id: row.id, image, desktopImage, styleId: 'picture-book', styleLabel: '云端封面',
      prompt: '', idea: '', createdAt: Date.parse(row.created_at) || 0, durationMs: 0,
    } : null
    return {
      id: row.id, title: row.title, url: row.url || row.id, siteName: row.site_name || '',
      versions, activeVersionId: versions[0]?.id ?? '',
      cover: coverImageFor(cover, desktop), createdAt: Date.parse(row.created_at) || 0,
    }
  }).filter((book) => book.versions.length > 0)
}

/** Delete an uploaded storybook row and its cover/audio files (session-scoped). */
export async function deleteCloudStoryBook(id: string): Promise<boolean> {
  if (!isSupabaseConfigured() || !id) return false
  try {
    const client = await getSupabaseClient()
    const { data: sessionData } = await client.auth.getSession()
    const uid = sessionData.session?.user?.id
    if (!uid) return false
    const { data: rows } = await client.from('story_books')
      .select('cover_path,cover_desktop_path,versions').eq('id', id).eq('owner_id', uid)
    const row = (rows ?? [])[0] as Pick<CloudStoryBookRow, 'cover_path' | 'cover_desktop_path' | 'versions'> | undefined
    const { data, error } = await client.from('story_books')
      .delete().eq('id', id).eq('owner_id', uid).select('id')
    if (error || !data?.length) return false
    const files = [row?.cover_path, row?.cover_desktop_path,
      ...(row?.versions ?? []).map((v) => v.audio_path)]
      .filter((path): path is string => Boolean(path))
    if (files.length) await client.storage.from(STORY_BOOKS_BUCKET).remove(files)
    window.dispatchEvent(new CustomEvent(STORY_BOOKS_UPDATED_EVENT))
    return true
  } catch { return false }
}

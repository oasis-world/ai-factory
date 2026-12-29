import { audioUrl } from './comfyAudio'
import { ensureCloudUserId } from './cloudAuth'
import type { ComicAudioRef } from './comicVoiceTypes'
import { getSupabaseClient } from './supabaseClient'
import { isSupabaseConfigured } from './supabaseConfig'
import type { StudioVoice, VoiceMode } from './voiceStudio'
import { voiceLanguageOf } from './voiceLanguages'

export const STUDIO_VOICES_BUCKET = 'studio-voices'
export const CLOUD_VOICES_UPDATED_EVENT = 'ai-factory:cloud-voices-updated'

type Client = Awaited<ReturnType<typeof getSupabaseClient>>

interface CloudVoiceRow {
  id: string
  title: string
  language: string
  mode: string
  engine_label: string
  workflow_name: string
  description: string
  text: string
  speaker: string | null
  speaker_label: string | null
  reference_name: string | null
  reference_text: string | null
  audio_path: string
  audio_filename: string
  reference_path: string | null
  reference_filename: string | null
  seed: number | null
  duration_ms: number | null
  created_at: string
}

function audioExt(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '')
  return ext && ext.length <= 5 ? ext : 'wav'
}

function safeKey(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, '') || `voice-${Date.now()}`
}

function publicUrl(client: Client, path: string): string {
  return client.storage.from(STUDIO_VOICES_BUCKET).getPublicUrl(path).data.publicUrl
}

async function fetchBlob(url: string): Promise<Blob> {
  const response = await fetch(url)
  if (!response.ok) throw new Error('读取音色音频失败，请确认本机 ComfyUI 仍在运行。')
  return response.blob()
}

async function uploadBlob(client: Client, path: string, blob: Blob): Promise<void> {
  const { error } = await client.storage.from(STUDIO_VOICES_BUCKET)
    .upload(path, blob, { upsert: true, contentType: blob.type || undefined })
  if (error) throw error
}

function friendlyError(cause: unknown): string {
  const raw = cause instanceof Error ? cause.message
    : cause && typeof cause === 'object' && 'message' in cause
      ? String((cause as { message: unknown }).message) : String(cause)
  if (/cloud_voices|schema cache|PGRST205|Could not find the table/i.test(raw)) {
    return '云端音色表还没创建：请在 Supabase SQL Editor 运行本仓库 supabase/schema.sql 后重试。'
  }
  if (/studio-voices|bucket/i.test(raw)) {
    return '云端音色存储桶还没创建：请运行 supabase/schema.sql 后重试。'
  }
  if (/anonymous/i.test(raw)) return '共享项目未开启匿名登录：请在 Supabase Authentication 启用 Anonymous sign-ins。'
  if (/row-level security|RLS|policy/i.test(raw)) return '云端权限不足，请确认已运行最新版 supabase/schema.sql。'
  return raw
}

/** Upload an approved timbre (audio, optional reference clip and all metadata). */
export async function uploadVoiceToCloud(voice: StudioVoice): Promise<void> {
  if (!isSupabaseConfigured()) {
    throw new Error('未配置云端 Supabase（.env.local 的 VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY）。')
  }
  try {
    const client = await getSupabaseClient()
    const ownerId = await ensureCloudUserId()
    const key = safeKey(voice.id)
    const audioPath = `${ownerId}/${key}.${audioExt(voice.audio.filename)}`
    await uploadBlob(client, audioPath, await fetchBlob(audioUrl(voice.audio)))

    let referencePath: string | null = null
    let referenceFilename: string | null = null
    if (voice.referenceRef) {
      try {
        referenceFilename = voice.referenceRef.filename
        referencePath = `${ownerId}/${key}-ref.${audioExt(referenceFilename)}`
        await uploadBlob(client, referencePath, await fetchBlob(audioUrl(voice.referenceRef)))
      } catch { referencePath = null; referenceFilename = null }
    }

    const { error } = await client.from('cloud_voices').upsert({
      id: voice.id,
      owner_id: ownerId,
      title: voice.title.slice(0, 120),
      language: voiceLanguageOf(voice.language),
      mode: voice.mode,
      engine_label: voice.engineLabel ?? '',
      workflow_name: voice.workflowName ?? '',
      description: voice.description ?? '',
      text: voice.text ?? '',
      speaker: voice.speaker ?? null,
      speaker_label: voice.speakerLabel ?? null,
      reference_name: voice.referenceName ?? null,
      reference_text: voice.referenceText ?? null,
      audio_path: audioPath,
      audio_filename: voice.audio.filename,
      reference_path: referencePath,
      reference_filename: referenceFilename,
      seed: voice.seed ?? null,
      duration_ms: voice.durationMs ?? null,
      created_at: new Date(voice.createdAt || Date.now()).toISOString(),
    }, { onConflict: 'id' })
    if (error) throw error
    window.dispatchEvent(new CustomEvent(CLOUD_VOICES_UPDATED_EVENT))
  } catch (cause) {
    throw new Error(friendlyError(cause), { cause })
  }
}

/** Public cloud timbres as StudioVoice records, ready for a future gallery page. */
export async function loadCloudVoices(limit = 60): Promise<StudioVoice[]> {
  if (!isSupabaseConfigured()) return []
  const client = await getSupabaseClient()
  const { data, error } = await client.from('cloud_voices')
    .select('*').order('created_at', { ascending: false }).limit(limit)
  if (error || !data) return []
  return (data as CloudVoiceRow[]).map((row) => {
    const audio: ComicAudioRef = {
      filename: row.audio_filename || row.audio_path.split('/').pop() || 'voice.wav',
      subfolder: '', type: 'output',
      dataUrl: publicUrl(client, row.audio_path),
    }
    const referenceRef: ComicAudioRef | undefined = row.reference_path ? {
      filename: row.reference_filename || row.reference_path.split('/').pop() || 'reference.wav',
      subfolder: '', type: 'input',
      dataUrl: publicUrl(client, row.reference_path),
    } : undefined
    const mode: VoiceMode = row.mode === 'clone' || row.mode === 'preset' ? row.mode : 'design'
    return {
      id: row.id, title: row.title, language: voiceLanguageOf(row.language), mode,
      engineLabel: row.engine_label, workflowName: row.workflow_name,
      description: row.description, text: row.text,
      speaker: row.speaker ?? undefined, speakerLabel: row.speaker_label ?? undefined,
      referenceName: row.reference_name ?? undefined,
      referenceText: row.reference_text ?? undefined,
      referenceRef, audio, seed: row.seed ?? undefined,
      createdAt: Date.parse(row.created_at) || 0, durationMs: row.duration_ms ?? 0,
    }
  })
}

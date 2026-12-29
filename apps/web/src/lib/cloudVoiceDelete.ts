import { getSupabaseClient } from './supabaseClient'
import { isSupabaseConfigured } from './supabaseConfig'
import { CLOUD_VOICES_UPDATED_EVENT, STUDIO_VOICES_BUCKET } from './cloudVoices'

interface VoiceFileRow {
  id: string
  audio_path: string
  reference_path: string | null
}

async function currentOwnerId(): Promise<string> {
  const client = await getSupabaseClient()
  const { data } = await client.auth.getSession()
  return data.session?.user?.id ?? ''
}

/** Delete one uploaded voice row and its audio files (session-scoped). */
export async function deleteCloudVoice(id: string): Promise<boolean> {
  if (!isSupabaseConfigured() || !id) return false
  try {
    const client = await getSupabaseClient()
    const uid = await currentOwnerId()
    if (!uid) return false
    const { data: rows } = await client.from('cloud_voices')
      .select('id,audio_path,reference_path').eq('id', id).eq('owner_id', uid)
    const row = (rows ?? [])[0] as VoiceFileRow | undefined
    const { data, error } = await client.from('cloud_voices')
      .delete().eq('id', id).eq('owner_id', uid).select('id')
    if (error || !data?.length) return false
    const files = [row?.audio_path, row?.reference_path]
      .filter((path): path is string => Boolean(path))
    if (files.length) await client.storage.from(STUDIO_VOICES_BUCKET).remove(files)
    window.dispatchEvent(new CustomEvent(CLOUD_VOICES_UPDATED_EVENT))
    return true
  } catch { return false }
}

/** Batch-delete uploaded voices and their audio files (清空全部). */
export async function deleteCloudVoices(ids: string[]): Promise<void> {
  if (!isSupabaseConfigured() || !ids.length) return
  try {
    const client = await getSupabaseClient()
    const uid = await currentOwnerId()
    if (!uid) return
    const { data: rows } = await client.from('cloud_voices')
      .select('id,audio_path,reference_path').eq('owner_id', uid).in('id', ids)
    const found = (rows ?? []) as VoiceFileRow[]
    if (!found.length) return
    const { error } = await client.from('cloud_voices')
      .delete().eq('owner_id', uid).in('id', found.map((row) => row.id))
    if (error) return
    const files = found.flatMap((row) => [row.audio_path, row.reference_path])
      .filter((path): path is string => Boolean(path))
    if (files.length) await client.storage.from(STUDIO_VOICES_BUCKET).remove(files)
    window.dispatchEvent(new CustomEvent(CLOUD_VOICES_UPDATED_EVENT))
  } catch { /* best effort */ }
}

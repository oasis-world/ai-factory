import { ensureCloudUserId } from './cloudAuth'
import { CLOUD_VOICES_UPDATED_EVENT } from './cloudVoices'
import { getSupabaseClient } from './supabaseClient'
import { isSupabaseConfigured } from './supabaseConfig'

/** Rename one uploaded voice row in `cloud_voices` (owner-scoped), audio untouched. */
export async function renameCloudVoice(id: string, title: string): Promise<boolean> {
  const nextTitle = title.trim().slice(0, 120)
  if (!isSupabaseConfigured() || !id || !nextTitle) return false
  try {
    const client = await getSupabaseClient()
    const uid = await ensureCloudUserId()
    const { data, error } = await client.from('cloud_voices')
      .update({ title: nextTitle })
      .eq('id', id)
      .eq('owner_id', uid)
      .select('id')
    if (error || !data?.length) return false
    window.dispatchEvent(new CustomEvent(CLOUD_VOICES_UPDATED_EVENT))
    return true
  } catch {
    return false
  }
}

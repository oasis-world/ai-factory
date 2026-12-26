import { getSupabaseClient } from './supabaseClient'

/** Existing session, or a fresh anonymous identity (one-hour pattern). */
export async function ensureCloudUserId(): Promise<string> {
  const client = await getSupabaseClient()
  const { data } = await client.auth.getSession()
  if (data.session?.user) return data.session.user.id
  const { data: created, error } = await client.auth.signInAnonymously()
  if (error) throw error
  if (!created.session?.user) throw new Error('云端登录失败，请稍后重试。')
  return created.session.user.id
}

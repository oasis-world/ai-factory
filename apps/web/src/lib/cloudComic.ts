import { uploadPlazaPage, COMIC_BUCKET } from './cloudPageUpload'
import { plazaPages } from './comicPlaza'
import type { ComicProject } from './comicStore'
import { getSupabaseClient } from './supabaseClient'
import { isSupabaseConfigured } from './supabaseConfig'

export { COMIC_BUCKET } from './cloudPageUpload'

/**
 * Cloud comic repository on the Supabase project shared with `one-hour`.
 *
 * - Identity follows one-hour's account.ts: an anonymous session is
 *   created on demand, so publishing needs no email wall; binding an
 *   email later upgrades the same uid (see profiles in one-hour).
 * - Images go to the dedicated `comic-pages` bucket, NEVER the
 *   `chat-images` bucket: one-hour's purge-chat-images Edge Function
 *   sweeps that bucket for orphaned photos and would delete comics.
 * - Only finished plaza pages are published; drafts stay in localStorage.
 * - New tables carry no expires_at, so one-hour's 1-hour purge cannot
 *   touch published comics.
 */
export const COMIC_PUBLISHED_EVENT = 'ai-factory:comic-published'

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

function toUserMessage(cause: unknown): string {
  // Supabase errors are plain objects, not Error instances.
  const message = cause instanceof Error ? cause.message
    : cause && typeof cause === 'object' && 'message' in cause
      ? String((cause as { message: unknown }).message)
      : String(cause)
  if (/comic_projects|comic_pages|comic_page_fillins|comic_fillin_votes|comic_page_submissions|comic_page_submission_votes|story_text|story_source|prompt_text|negative_prompt|workflow_name|try_adopt_fillin|try_adopt_page_submission|approve_page_submission|reject_page_submission|schema cache|PGRST205|Could not find the table/i.test(message)) {
    return '云端漫画表还没创建：请在共享 Supabase 项目的 SQL Editor 运行本仓库 supabase/schema.sql 后重试。'
  }
  if (/anonymous/i.test(message)) {
    return '共享项目未开启匿名登录：请在 Supabase Authentication → Providers 启用 Anonymous sign-ins。'
  }
  return message
}

/** Copy every finished page of a local project to Storage + Postgres. */
export async function publishComicProject(project: ComicProject): Promise<number> {
  if (!isSupabaseConfigured()) throw new Error('未配置云端 Supabase（.env.local 的 VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY）。')
  const finished = plazaPages(project)
  if (!finished.length) throw new Error('没有可发布的页面：先生成整页并审核通过。')
  const client = await getSupabaseClient()
  const ownerId = await ensureCloudUserId()
  const now = new Date().toISOString()
  const rows: {
    page_index: number; image_path: string; thumb_path: string
    story_text?: string; story_source?: string
    prompt_text?: string; negative_prompt?: string | null; workflow_name?: string | null
  }[] = []

  for (const entry of finished) {
    const uploaded = await uploadPlazaPage(entry, `${ownerId}/${project.id}/${entry.index}`)
    if (!uploaded) continue
    rows.push({
      page_index: entry.index, image_path: uploaded.imagePath, thumb_path: uploaded.thumbPath,
      // Story fields only ride along when the local page has an approved story:
      // republishing a still-blank local page must not erase a community
      // story already adopted into the cloud row (omitted columns stay put).
      ...(entry.story ? {
        story_text: entry.story,
        story_source: entry.storySource ?? 'author',
      } : {}),
      // Same omit-when-absent rule as the story: republishing a page whose
      // generation record is missing locally must not erase cloud provenance.
      ...(entry.prompt ? {
        prompt_text: entry.prompt,
        negative_prompt: entry.negativePrompt ?? null,
        workflow_name: entry.workflowName ?? null,
      } : {}),
    })
  }
  if (!rows.length) throw new Error('没有可发布的页面：先生成整页并审核通过。')

  const { error: projectError } = await client.from('comic_projects').upsert({
    id: project.id, owner_id: ownerId, title: project.title, outline: project.outline,
    style: project.style ?? null, visibility: 'public', published_at: now, updated_at: now,
  }, { onConflict: 'id' })
  if (projectError) throw projectError

  const { error: pagesError } = await client.from('comic_pages').upsert(
    rows.map((row) => ({ project_id: project.id, owner_id: ownerId, ...row })),
    { onConflict: 'project_id,page_index' },
  )
  if (pagesError) throw pagesError
  return rows.length
}

/**
 * Upload one approved page story the moment it passes review, before its
 * image exists. The project row starts private and only becomes public when
 * finished pages are published; republishing rewrites story_text from the
 * local copy, so this is a best-effort early upload, never the only copy.
 */
export async function uploadApprovedStory(
  project: ComicProject, pageIndex: number, storyText: string,
): Promise<void> {
  if (!isSupabaseConfigured() || !storyText.trim()) return
  const client = await getSupabaseClient()
  const ownerId = await ensureCloudUserId()
  const now = new Date().toISOString()
  // Preserve visibility: an already-published comic must not go private again.
  const { data: existing } = await client.from('comic_projects')
    .select('visibility').eq('id', project.id).maybeSingle()
  const { error: projectError } = await client.from('comic_projects').upsert({
    id: project.id, owner_id: ownerId, title: project.title, outline: project.outline,
    style: project.style ?? null,
    visibility: (existing?.visibility as string | undefined) ?? 'private',
    updated_at: now,
  }, { onConflict: 'id' })
  if (projectError) throw projectError
  // Only story_text is written, so an already-published image stays untouched.
  const { error: pageError } = await client.from('comic_pages').upsert({
    project_id: project.id, owner_id: ownerId, page_index: pageIndex,
    story_text: storyText.trim(), story_source: 'author',
  }, { onConflict: 'project_id,page_index' })
  if (pageError) throw pageError
}

/**
 * Delete a published comic from the cloud entirely (row cascade removes its
 * pages, fill-ins and votes; storage objects are removed best-effort).
 * Session-scoped: without an existing cloud session there is nothing this
 * browser could have published, so no identity is minted just to delete.
 * Returns whether a row was actually deleted; never throws.
 */
export async function deleteCloudComicProject(projectId: string): Promise<boolean> {
  if (!isSupabaseConfigured()) return false
  try {
    const client = await getSupabaseClient()
    const { data: sessionData } = await client.auth.getSession()
    if (!sessionData.session?.user) return false
    const { data: pages } = await client.from('comic_pages')
      .select('image_path,thumb_path').eq('project_id', projectId)
    const { data, error } = await client.from('comic_projects')
      .delete().eq('id', projectId).select('id')
    if (error || !data?.length) return false
    const files = ((pages ?? []) as { image_path: string | null; thumb_path: string | null }[])
      .flatMap((page) => [page.image_path, page.thumb_path])
      .filter((path): path is string => Boolean(path))
    if (files.length) {
      try { await client.storage.from(COMIC_BUCKET).remove(files) } catch { /* orphaned files stay invisible */ }
    }
    window.dispatchEvent(new CustomEvent(COMIC_PUBLISHED_EVENT))
    return true
  } catch {
    return false
  }
}

/** Take a comic off the public plaza (files stay, rows stop being listed). */
export async function unpublishComicProject(projectId: string): Promise<void> {
  const client = await getSupabaseClient()
  const { error } = await client.from('comic_projects')
    .update({ visibility: 'private', updated_at: new Date().toISOString() })
    .eq('id', projectId)
  if (error) throw error
}

export { toUserMessage as cloudComicErrorMessage }

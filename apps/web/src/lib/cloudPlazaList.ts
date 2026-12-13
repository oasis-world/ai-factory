import { identityFor } from './anonymousIdentity'
import { COMIC_BUCKET } from './cloudComic'
import type { PlazaComic } from './comicPlaza'
import { getSupabaseClient } from './supabaseClient'
import { isSupabaseConfigured } from './supabaseConfig'

/** Existing cloud session uid, or null. Never mints one: browsing the plaza
 *  (and telling my comics from others') must stay login-free. */
export async function getExistingCloudUserId(): Promise<string | null> {
  if (!isSupabaseConfigured()) return null
  const client = await getSupabaseClient()
  const { data } = await client.auth.getSession()
  return data.session?.user.id ?? null
}

interface CloudPageRow {
  page_index: number
  image_path: string | null
  thumb_path: string | null
  story_text?: string | null
  story_source?: string | null
  prompt_text?: string | null
  negative_prompt?: string | null
  workflow_name?: string | null
  created_at: string
  project: {
    id: string
    title: string
    outline: string
    style: string | null
    owner_id?: string | null
    published_at?: string | null
  } | null
}

/** Public plaza from the shared project; readable without any login. */
export async function listPublicComics(): Promise<PlazaComic[]> {
  if (!isSupabaseConfigured()) return []
  const client = await getSupabaseClient()
  const runQuery = (columns: string) => client
    .from('comic_pages')
    .select(columns)
    .eq('project.visibility', 'public')
    .order('page_index', { ascending: true })
    .limit(1000)
  // story columns arrive with the novel schema; until it is applied on an
  // existing deployment, fall back to the pre-novel select instead of
  // breaking the whole plaza. owner_id (the creator, for the shelf byline)
  // degrades the same way.
  const projectCols = 'id,title,outline,style,visibility,published_at'
  let { data, error } = await runQuery(
    `page_index,image_path,thumb_path,story_text,story_source,prompt_text,negative_prompt,workflow_name,created_at,project:comic_projects!inner(${projectCols},owner_id)`,
  )
  // Generation-provenance columns behave like the story columns: until they
  // are applied on an existing deployment, drop just those and keep the rest.
  if (error && /prompt_text|negative_prompt|workflow_name/i.test(error.message)) {
    ({ data, error } = await runQuery(
      `page_index,image_path,thumb_path,story_text,story_source,created_at,project:comic_projects!inner(${projectCols},owner_id)`,
    ))
  }
  if (error && /story_text|story_source|owner_id/i.test(error.message)) {
    ({ data, error } = await runQuery(
      `page_index,image_path,thumb_path,created_at,project:comic_projects!inner(${projectCols},owner_id)`,
    ))
  }
  if (error && /owner_id/i.test(error.message)) {
    ({ data, error } = await runQuery(
      `page_index,image_path,thumb_path,created_at,project:comic_projects!inner(${projectCols})`,
    ))
  }
  if (error) throw error
  const rows = (data ?? []) as unknown as CloudPageRow[]
  const byProject = new Map<string, PlazaComic>()
  for (const row of rows) {
    if (!row.project) continue
    const comic = byProject.get(row.project.id) ?? {
      id: row.project.id,
      title: row.project.title,
      outline: row.project.outline,
      style: (row.project.style ?? undefined) as unknown as PlazaComic['style'],
      pages: [],
      updatedAt: 0,
      // Same derived identity the fill-ins use, so a creator's face and name
      // read alike across the plaza and the novel.
      author: row.project.owner_id ? identityFor(row.project.owner_id) : undefined,
    }
    const createdAt = Date.parse(row.created_at) || 0
    // Republishing overwrites the same storage path, so the bare public URL
    // never changes and already-mounted <img> elements keep showing the old
    // bitmap. Suffixing the publish timestamp changes the URL on every
    // publish, forcing a refetch of replaced pages.
    const version = row.project.published_at
      ? `?v=${encodeURIComponent(row.project.published_at)}`
      : ''
    comic.pages.push({
      id: `${row.project.id}:${row.page_index}`,
      projectId: row.project.id,
      index: row.page_index,
      createdAt,
      story: row.story_text?.trim() || undefined,
      storySource: row.story_text?.trim()
        ? (row.story_source === 'community' ? 'community' as const : 'author' as const)
        : undefined,
      prompt: row.prompt_text?.trim() || undefined,
      negativePrompt: row.negative_prompt?.trim() || undefined,
      workflowName: row.workflow_name?.trim() || undefined,
      url: row.image_path
        ? `${client.storage.from(COMIC_BUCKET).getPublicUrl(row.image_path).data.publicUrl}${version}`
        : undefined,
      thumbUrl: row.image_path && row.thumb_path
        ? `${client.storage.from(COMIC_BUCKET).getPublicUrl(row.thumb_path).data.publicUrl}${version}`
        : undefined,
    })
    comic.updatedAt = Math.max(comic.updatedAt, createdAt)
    byProject.set(row.project.id, comic)
  }
  return [...byProject.values()].sort((a, b) => b.updatedAt - a.updatedAt)
}

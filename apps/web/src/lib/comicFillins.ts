import { nicknameFor } from './anonymousIdentity'
import { COMIC_PUBLISHED_EVENT, ensureCloudUserId } from './cloudComic'
import { getSupabaseClient } from './supabaseClient'
import { isSupabaseConfigured } from './supabaseConfig'

/** Votes needed for a community fill-in to become the page's official story.
 *  Keep in sync with v_threshold in try_adopt_fillin() (supabase/schema.sql). */
export const FILLIN_ADOPT_THRESHOLD = 3

export type FillinStatus = 'pending' | 'adopted' | 'closed'

export interface CommunityFillin {
  id: string
  pageIndex: number
  authorId: string
  authorName: string
  text: string
  status: FillinStatus
  createdAt: string
  voteCount: number
  votedByMe: boolean
  isMine: boolean
}

interface FillinRow {
  id: string
  page_index: number
  author_id: string
  author_name: string | null
  text: string
  status: FillinStatus
  created_at: string
}

/** All community submissions for one comic, with vote counts for the reader. */
export async function listFillins(projectId: string): Promise<CommunityFillin[]> {
  if (!isSupabaseConfigured()) return []
  const client = await getSupabaseClient()
  const { data, error } = await client
    .from('comic_page_fillins')
    .select('id,page_index,author_id,author_name,text,status,created_at')
    .eq('project_id', projectId)
    .order('created_at', { ascending: true })
    .limit(200)
  if (error) throw error
  const rows = (data ?? []) as unknown as FillinRow[]
  if (!rows.length) return []
  const { data: votes, error: votesError } = await client
    .from('comic_fillin_votes')
    .select('fillin_id,voter_id')
    .in('fillin_id', rows.map((row) => row.id))
  if (votesError) throw votesError
  const { data: session } = await client.auth.getSession()
  const me = session.session?.user.id
  const counts = new Map<string, number>()
  const mine = new Set<string>()
  for (const vote of (votes ?? []) as { fillin_id: string; voter_id: string }[]) {
    counts.set(vote.fillin_id, (counts.get(vote.fillin_id) ?? 0) + 1)
    if (me && vote.voter_id === me) mine.add(vote.fillin_id)
  }
  return rows.map((row) => ({
    id: row.id,
    pageIndex: row.page_index,
    authorId: row.author_id,
    // Rows posted before nicknames existed fall back to the id-derived name.
    authorName: row.author_name?.trim() || nicknameFor(row.author_id),
    text: row.text,
    status: row.status,
    createdAt: row.created_at,
    voteCount: counts.get(row.id) ?? 0,
    votedByMe: mine.has(row.id),
    isMine: Boolean(me && row.author_id === me),
  }))
}

/** Submit a补写 for one blank page to the community (signed-in identity required). */
export async function submitFillin(
  projectId: string, pageIndex: number, text: string,
): Promise<string> {
  const trimmed = text.trim()
  if (!trimmed) throw new Error('补写内容不能为空。')
  const client = await getSupabaseClient()
  const authorId = await ensureCloudUserId()
  const { data, error } = await client
    .from('comic_page_fillins')
    .insert({
      project_id: projectId, page_index: pageIndex, author_id: authorId,
      author_name: nicknameFor(authorId), text: trimmed,
    })
    .select('id')
    .single()
  if (error) throw error
  return (data as { id: string }).id
}

/** Withdraw my own submission from the community (any status; the delete is
 *  scoped to the author and its vote rows cascade away with it). */
export async function deleteFillin(fillinId: string): Promise<void> {
  const client = await getSupabaseClient()
  const authorId = await ensureCloudUserId()
  const { data, error } = await client
    .from('comic_page_fillins')
    .delete().eq('id', fillinId).eq('author_id', authorId)
    .select('id')
  if (error) throw error
  if (!data?.length) throw new Error('只能删除自己的投稿（可能已被删除）')
}

/**
 * Toggle my vote on a submission, then ask the server to adopt it if the
 * threshold is reached. Adoption rewrites the cloud page story, so the plaza
 * is told to refresh (COMIC_PUBLISHED_EVENT) when it happens.
 */
export async function setFillinVote(fillin: CommunityFillin, voted: boolean): Promise<boolean> {
  const client = await getSupabaseClient()
  const voterId = await ensureCloudUserId()
  if (voted) {
    const { error } = await client.from('comic_fillin_votes')
      .delete().eq('fillin_id', fillin.id).eq('voter_id', voterId)
    if (error) throw error
    return false
  }
  const { error } = await client.from('comic_fillin_votes')
    .insert({ fillin_id: fillin.id, voter_id: voterId })
  if (error) throw error
  const { data: adopted, error: adoptError } = await client
    .rpc('try_adopt_fillin', { p_fillin_id: fillin.id })
  if (adoptError) throw adoptError
  if (adopted === true) {
    window.dispatchEvent(new CustomEvent(COMIC_PUBLISHED_EVENT))
  }
  return adopted === true
}

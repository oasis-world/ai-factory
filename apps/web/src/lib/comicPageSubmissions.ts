import { nicknameFor } from './anonymousIdentity'
import { uploadPlazaPage } from './cloudPageUpload'
import { COMIC_BUCKET, COMIC_PUBLISHED_EVENT, ensureCloudUserId } from './cloudComic'
import { plazaPages } from './comicPlaza'
import { newId, type ComicProject } from './comicStore'
import { getSupabaseClient } from './supabaseClient'
import { isSupabaseConfigured } from './supabaseConfig'

/** Votes a community page submission needs (plus the author's approval)
 *  before it joins the comic. Keep in sync with v_threshold in
 *  try_adopt_page_submission() (supabase/schema.sql). */
export const PAGE_SUBMISSION_ADOPT_THRESHOLD = 3

export type PageSubmissionStatus = 'pending' | 'adopted' | 'rejected'

export interface CommunityPageSubmission {
  id: string
  authorId: string
  authorName: string
  thumbUrl?: string
  imageUrl?: string
  story?: string
  status: PageSubmissionStatus
  /** The original author has approved; adoption still waits on votes. */
  authorApproved: boolean
  adoptedPageIndex?: number
  voteCount: number
  votedByMe: boolean
  isMine: boolean
  createdAt: string
}

interface SubmissionRow {
  id: string
  author_id: string
  author_name: string | null
  image_path: string
  thumb_path: string | null
  story_text: string | null
  status: PageSubmissionStatus
  author_approved_at: string | null
  adopted_page_index: number | null
  created_at: string
}

/** All community page submissions for one comic, with vote counts for the reader. */
export async function listPageSubmissions(projectId: string): Promise<CommunityPageSubmission[]> {
  if (!isSupabaseConfigured()) return []
  const client = await getSupabaseClient()
  const { data, error } = await client
    .from('comic_page_submissions')
    .select('id,author_id,author_name,image_path,thumb_path,story_text,status,author_approved_at,adopted_page_index,created_at')
    .eq('project_id', projectId)
    .order('created_at', { ascending: true })
    .limit(200)
  if (error) throw error
  const rows = (data ?? []) as unknown as SubmissionRow[]
  if (!rows.length) return []
  const { data: votes, error: votesError } = await client
    .from('comic_page_submission_votes')
    .select('submission_id,voter_id')
    .in('submission_id', rows.map((row) => row.id))
  if (votesError) throw votesError
  const { data: session } = await client.auth.getSession()
  const me = session.session?.user.id
  const counts = new Map<string, number>()
  const mine = new Set<string>()
  for (const vote of (votes ?? []) as { submission_id: string; voter_id: string }[]) {
    counts.set(vote.submission_id, (counts.get(vote.submission_id) ?? 0) + 1)
    if (me && vote.voter_id === me) mine.add(vote.submission_id)
  }
  const urlOf = (path: string | null | undefined) =>
    path ? client.storage.from(COMIC_BUCKET).getPublicUrl(path).data.publicUrl : undefined
  return rows.map((row) => ({
    id: row.id,
    authorId: row.author_id,
    // Rows posted before nicknames existed fall back to the id-derived name.
    authorName: row.author_name?.trim() || nicknameFor(row.author_id),
    thumbUrl: urlOf(row.thumb_path),
    imageUrl: urlOf(row.image_path),
    story: row.story_text?.trim() || undefined,
    status: row.status,
    authorApproved: Boolean(row.author_approved_at),
    adoptedPageIndex: row.adopted_page_index ?? undefined,
    voteCount: counts.get(row.id) ?? 0,
    votedByMe: mine.has(row.id),
    isMine: Boolean(me && row.author_id === me),
    createdAt: row.created_at,
  }))
}

/**
 * Submit the latest finished page of a contribution workspace project
 * (`contributionFor` set) to the target comic's community queue. The page
 * joins the comic only after the vote threshold and the author's approval.
 */
export async function submitPageSubmission(project: ComicProject): Promise<void> {
  if (!isSupabaseConfigured()) throw new Error('未配置云端 Supabase（.env.local 的 VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY）。')
  const targetId = project.contributionFor
  if (!targetId) throw new Error('这个项目不是社区投稿项目：请从广场漫画的衍生创作进入。')
  const finished = plazaPages(project)
  const entry = finished[finished.length - 1]
  if (!entry) throw new Error('没有可投稿的页面：先生成整页并审核通过。')
  const client = await getSupabaseClient()
  const authorId = await ensureCloudUserId()
  const submissionId = newId()
  const uploaded = await uploadPlazaPage(
    entry, `${authorId}/contributions/${targetId}/${submissionId}`)
  if (!uploaded) throw new Error('没有可投稿的页面：先生成整页并审核通过。')
  const { error } = await client.from('comic_page_submissions').insert({
    id: submissionId,
    project_id: targetId,
    author_id: authorId,
    author_name: nicknameFor(authorId),
    image_path: uploaded.imagePath,
    thumb_path: uploaded.thumbPath,
    // A skipped (blank) story stays blank in the adopted page, like author pages.
    story_text: entry.story?.trim() || null,
  })
  if (error) throw error
}

/**
 * Toggle my vote on a submission, then ask the server to adopt it if votes
 * and the author's approval both hold. Adoption appends the page to the
 * comic, so the plaza is told to refresh (COMIC_PUBLISHED_EVENT).
 */
export async function setPageSubmissionVote(
  submission: CommunityPageSubmission, voted: boolean,
): Promise<boolean> {
  const client = await getSupabaseClient()
  const voterId = await ensureCloudUserId()
  if (voted) {
    const { error } = await client.from('comic_page_submission_votes')
      .delete().eq('submission_id', submission.id).eq('voter_id', voterId)
    if (error) throw error
    return false
  }
  const { error } = await client.from('comic_page_submission_votes')
    .insert({ submission_id: submission.id, voter_id: voterId })
  if (error) throw error
  const { data: adopted, error: adoptError } = await client
    .rpc('try_adopt_page_submission', { p_submission_id: submission.id })
  if (adoptError) throw adoptError
  if (adopted === true) window.dispatchEvent(new CustomEvent(COMIC_PUBLISHED_EVENT))
  return adopted === true
}

/** The comic's original author approves a submission (adopts at once when
 *  the vote threshold already holds). Returns whether it was adopted. */
export async function approvePageSubmission(submissionId: string): Promise<boolean> {
  const client = await getSupabaseClient()
  const { data: adopted, error } = await client
    .rpc('approve_page_submission', { p_submission_id: submissionId })
  if (error) throw error
  if (adopted === true) window.dispatchEvent(new CustomEvent(COMIC_PUBLISHED_EVENT))
  return adopted === true
}

/** The comic's original author rejects a pending submission. */
export async function rejectPageSubmission(submissionId: string): Promise<void> {
  const client = await getSupabaseClient()
  const { data, error } = await client
    .rpc('reject_page_submission', { p_submission_id: submissionId })
  if (error) throw error
  if (data !== true) throw new Error('只有原作者能拒绝待审投稿（它可能已被处理）。')
}

/** Withdraw my own pending submission from the community queue. */
export async function deletePageSubmission(submissionId: string): Promise<void> {
  const client = await getSupabaseClient()
  const authorId = await ensureCloudUserId()
  const { data, error } = await client
    .from('comic_page_submissions')
    .delete().eq('id', submissionId).eq('author_id', authorId).eq('status', 'pending')
    .select('id')
  if (error) throw error
  if (!data?.length) throw new Error('只能撤回自己尚未入册的投稿（可能已被处理）')
}

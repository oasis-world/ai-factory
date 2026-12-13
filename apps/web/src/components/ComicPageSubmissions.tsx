import { useCallback, useEffect, useState } from 'react'
import type { AnonymousIdentity } from '../lib/anonymousIdentity'
import { cloudComicErrorMessage } from '../lib/cloudComic'
import type { PlazaComic } from '../lib/comicPlaza'
import {
  approvePageSubmission, deletePageSubmission, listPageSubmissions,
  rejectPageSubmission, setPageSubmissionVote,
  type CommunityPageSubmission,
} from '../lib/comicPageSubmissions'
import { ComicPageSubmissionRow } from './ComicPageSubmissionRow'
import '../styles/plaza-submissions.css'

interface Props {
  comic: PlazaComic
  currentAuthor: AnonymousIdentity | null
}

function rankOf(submission: CommunityPageSubmission): number {
  return submission.status === 'pending' ? 0 : submission.status === 'adopted' ? 1 : 2
}

/** Community page submissions for one comic: readers vote, the original
 *  author approves, and the page joins the comic once both hold. */
export function ComicPageSubmissions({ comic, currentAuthor }: Props) {
  const [submissions, setSubmissions] = useState<CommunityPageSubmission[]>([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const isComicAuthor = !comic.author
    || Boolean(currentAuthor && comic.author.uid === currentAuthor.uid)

  const refresh = useCallback(async () => {
    try {
      setSubmissions(await listPageSubmissions(comic.id))
      setError('')
    } catch (cause) {
      setError(cloudComicErrorMessage(cause))
    } finally {
      setLoaded(true)
    }
  }, [comic.id])

  useEffect(() => {
    let cancelled = false
    void listPageSubmissions(comic.id)
      .then((rows) => {
        if (!cancelled) { setSubmissions(rows); setError('') }
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(cloudComicErrorMessage(cause))
      })
      .finally(() => { if (!cancelled) setLoaded(true) })
    return () => { cancelled = true }
  }, [comic.id])

  const act = useCallback(async (
    submission: CommunityPageSubmission,
    action: (s: CommunityPageSubmission) => Promise<unknown>,
  ): Promise<string | null> => {
    setBusyId(submission.id)
    try {
      await action(submission)
      await refresh()
      return null
    } catch (cause) {
      return cloudComicErrorMessage(cause)
    } finally {
      setBusyId(null)
    }
  }, [refresh])

  const onVote = useCallback((s: CommunityPageSubmission) =>
    act(s, (item) => setPageSubmissionVote(item, item.votedByMe)), [act])
  const onApprove = useCallback((s: CommunityPageSubmission) =>
    act(s, (item) => approvePageSubmission(item.id)), [act])
  const onReject = useCallback((s: CommunityPageSubmission) =>
    act(s, (item) => rejectPageSubmission(item.id)), [act])
  const onDelete = useCallback((s: CommunityPageSubmission) =>
    act(s, (item) => deletePageSubmission(item.id)), [act])

  if (!loaded) return null
  if (!submissions.length) {
    return error ? <p className="page-sub-error">{error}</p> : null
  }
  const sorted = [...submissions].sort((a, b) =>
    rankOf(a) - rankOf(b)
    || b.voteCount - a.voteCount
    || a.createdAt.localeCompare(b.createdAt))

  return (
    <section className="page-subs" aria-label="社区新页投稿">
      <h4>社区新页投稿（{submissions.filter((s) => s.status === 'pending').length} 篇待入册）</h4>
      {error && <p className="page-sub-error">{error}</p>}
      {sorted.map((submission) => (
        <ComicPageSubmissionRow
          key={submission.id}
          submission={submission}
          isComicAuthor={isComicAuthor}
          busy={busyId === submission.id}
          onVote={onVote}
          onApprove={onApprove}
          onReject={onReject}
          onDelete={onDelete}
        />
      ))}
    </section>
  )
}

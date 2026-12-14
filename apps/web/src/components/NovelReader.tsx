import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { cloudComicErrorMessage } from '../lib/cloudComic'
import {
  deleteFillin, listFillins, setFillinVote, submitFillin,
  type CommunityFillin,
} from '../lib/comicFillins'
import type { PlazaComic, PlazaPage } from '../lib/comicPlaza'
import type { FillinAi } from '../lib/novelFillinAi'
import {
  loadNovelDrafts, novelDraftKey, saveNovelDraft, type NovelDrafts,
} from '../lib/novelDrafts'
import { Icon } from './Icon'
import { NovelCelebration, type Celebration } from './NovelCelebration'
import { NovelChapter } from './NovelChapter'
import '../styles/comic-novel.css'

interface Props {
  comic: PlazaComic
  ai: FillinAi | null
  onClose: () => void
}

/**
 * 小说视图：每页左栏大图、右栏该页故事，拼成整本小说连贯阅读。作者跳过故事的
 * 页面留白征集社区补写：投稿公开可见、点赞达标即由服务端入选为正式故事；
 * 未发布到云端的漫画先存本地草稿。
 */
export function NovelReader({ comic, ai, onClose }: Props) {
  const overlayRef = useRef<HTMLDivElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)
  const [drafts, setDrafts] = useState<NovelDrafts>(loadNovelDrafts)
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [fillins, setFillins] = useState<CommunityFillin[]>([])
  const [fillinsError, setFillinsError] = useState('')
  const [celebration, setCelebration] = useState<Celebration | null>(null)
  // A cloud copy exists once any page carries a public URL; only then can
  // submissions be posted to the community tables.
  const published = comic.pages.some((page) => Boolean(page.url))

  const fetchFillins = useCallback(() => listFillins(comic.id), [comic.id])

  const refreshFillins = useCallback(async () => {
    if (!published) { setFillins([]); return }
    try {
      setFillins(await fetchFillins())
      setFillinsError('')
    } catch (cause) {
      setFillinsError(cloudComicErrorMessage(cause))
    }
  }, [published, fetchFillins])

  useEffect(() => {
    if (!published) return
    let cancelled = false
    void fetchFillins()
      .then((rows) => {
        if (!cancelled) { setFillins(rows); setFillinsError('') }
      })
      .catch((cause: unknown) => {
        if (!cancelled) setFillinsError(cloudComicErrorMessage(cause))
      })
    return () => { cancelled = true }
  }, [fetchFillins, published])

  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    previousFocus.current = document.activeElement as HTMLElement | null
    overlayRef.current?.focus()
    return () => {
      document.body.style.overflow = previous
      previousFocus.current?.focus?.()
    }
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (celebration) setCelebration(null)
      else if (editingKey) setEditingKey(null)
      else onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editingKey, celebration, onClose])

  const persistDraft = useCallback((page: PlazaPage, text: string) => {
    saveNovelDraft(novelDraftKey(comic.id, page.index), text)
    setDrafts(loadNovelDrafts())
    setEditingKey(null)
  }, [comic.id])

  /** Published comics post to the community; local-only comics stay as drafts. */
  const saveFillin = useCallback(async (page: PlazaPage, text: string): Promise<string | null> => {
    if (!published) {
      persistDraft(page, text)
      return null
    }
    try {
      await submitFillin(comic.id, page.index, text)
      saveNovelDraft(novelDraftKey(comic.id, page.index), '')
      setDrafts(loadNovelDrafts())
      setEditingKey(null)
      await refreshFillins()
      return null
    } catch (cause) {
      return cloudComicErrorMessage(cause)
    }
  }, [comic.id, published, refreshFillins, persistDraft])

  const voteFillin = useCallback(async (fillin: CommunityFillin): Promise<string | null> => {
    try {
      const adopted = await setFillinVote(fillin, fillin.votedByMe)
      await refreshFillins()
      if (adopted) {
        setCelebration({
          pageIndex: fillin.pageIndex, authorName: fillin.authorName, text: fillin.text,
        })
      }
      return null
    } catch (cause) {
      return cloudComicErrorMessage(cause)
    }
  }, [refreshFillins])

  const removeFillin = useCallback(async (fillin: CommunityFillin): Promise<string | null> => {
    try {
      await deleteFillin(fillin.id)
      await refreshFillins()
      return null
    } catch (cause) {
      return cloudComicErrorMessage(cause)
    }
  }, [refreshFillins])

  return createPortal(
    <div
      ref={overlayRef}
      className="novel-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`《${comic.title}》小说`}
      tabIndex={-1}
      onClick={(event) => { if (event.target === event.currentTarget) onClose() }}
    >
      <div className="novel-card">
        <header className="novel-bar">
          <div className="novel-title">
            <strong>{comic.title}</strong>
          </div>
          <button type="button" className="novel-close" onClick={onClose} aria-label="关闭小说">
            <Icon name="close" size={16} />
          </button>
        </header>

        <div className="novel-scroll">
          {comic.pages.map((page, index) => (
            <NovelChapter
              key={page.id}
              comic={comic}
              page={page}
              draft={drafts[novelDraftKey(comic.id, page.index)]}
              fillins={fillins.filter((fillin) => fillin.pageIndex === page.index)}
              fillinsError={fillinsError}
              published={published}
              ai={ai}
              previousStory={index > 0 ? comic.pages[index - 1]?.story : undefined}
              editing={editingKey === novelDraftKey(comic.id, page.index)}
              onStartEdit={() => setEditingKey(novelDraftKey(comic.id, page.index))}
              onCancelEdit={() => setEditingKey(null)}
              onSave={(text) => saveFillin(page, text)}
              onVote={(fillin) => voteFillin(fillin)}
              onDelete={(fillin) => removeFillin(fillin)}
              onClearDraft={() => persistDraft(page, '')}
            />
          ))}
        </div>
      </div>
      {celebration && (
        <NovelCelebration
          comicTitle={comic.title}
          celebration={celebration}
          onClose={() => setCelebration(null)}
        />
      )}
    </div>,
    document.body,
  )
}

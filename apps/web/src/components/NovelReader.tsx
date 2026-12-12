import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { identityFor, type AnonymousIdentity } from '../lib/anonymousIdentity'
import { cloudComicErrorMessage, ensureCloudUserId } from '../lib/cloudComic'
import {
  deleteFillin, FILLIN_ADOPT_THRESHOLD, listFillins, setFillinVote, submitFillin,
  type CommunityFillin,
} from '../lib/comicFillins'
import type { PlazaComic, PlazaPage } from '../lib/comicPlaza'
import {
  fillinCharCount, generateFillinStory, MIN_FILLIN_CHARS, reviewFillin,
  type FillinAi,
} from '../lib/novelFillinAi'
import {
  loadNovelDrafts, novelDraftKey, saveNovelDraft, type NovelDrafts,
} from '../lib/novelDrafts'
import { NovelFillinList, Paragraphs } from './NovelFillinList'
import { PlazaPageImage } from './PlazaPageImage'
import { UserAvatar } from './UserAvatar'
import '../styles/comic-novel.css'

interface Props {
  comic: PlazaComic
  ai: FillinAi | null
  onClose: () => void
}

interface ChapterProps {
  comic: PlazaComic
  page: PlazaPage
  draft?: string
  fillins: CommunityFillin[]
  fillinsError: string
  published: boolean
  ai: FillinAi | null
  identity: AnonymousIdentity | null
  previousStory?: string
  editing: boolean
  onStartEdit: () => void
  onCancelEdit: () => void
  onSave: (text: string) => Promise<string | null>
  onVote: (fillin: CommunityFillin) => Promise<string | null>
  onDelete: (fillin: CommunityFillin) => Promise<string | null>
  onClearDraft: () => void
}

/** One novel chapter = one comic page: official story, community fill-ins, or a blank. */
function NovelChapter({
  comic, page, draft, fillins, fillinsError, published, ai, identity, previousStory, editing,
  onStartEdit, onCancelEdit, onSave, onVote, onDelete, onClearDraft,
}: ChapterProps) {
  const [text, setText] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [reviewing, setReviewing] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState('')
  const key = novelDraftKey(comic.id, page.index)
  const hasThumb = Boolean(page.url || page.image || page.legacy)
  const chars = fillinCharCount(text)
  const aiContext = {
    title: comic.title, outline: comic.outline,
    pageIndex: page.index, previousStory,
  }
  const startEdit = () => { setText(draft ?? ''); setError(''); onStartEdit() }

  const generate = async () => {
    if (!ai) {
      setError('还没有可用的模型：请先在「漫画创作」里选好本地或云端模型。')
      return
    }
    setGenerating(true)
    setError('')
    try {
      setText(await generateFillinStory(ai, aiContext, page))
    } catch (cause) {
      setError(`AI 生成失败：${cause instanceof Error ? cause.message : String(cause)}。也可以自己写，或换一个模型再试。`)
    } finally {
      setGenerating(false)
    }
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = text.trim()
    setError('')
    // 第一道关（硬性）：太短的稿子不进入模型审核，直接提示补齐。
    if (published && chars < MIN_FILLIN_CHARS) {
      setError(`补写太短了：至少写满 ${MIN_FILLIN_CHARS} 字再投稿（当前 ${chars} 字）。先按画面把这一页讲完整，或点「AI 帮我写」。`)
      return
    }
    setSubmitting(true)
    try {
      // 第二道关：模型初审相关性与通顺度；模型暂时不可用时放行，投票仍是第二层。
      if (published && ai) {
        setReviewing(true)
        try {
          const review = await reviewFillin(ai, aiContext, page, trimmed)
          if (!review.ok) {
            setError(`AI 初审未通过：${review.reason || '内容与这一页的画面或上下文不够相关'}。请修改后再提交，或点「AI 帮我写」按画面重写。`)
            return
          }
        } catch { /* 审核调用失败不拦截投稿 */ } finally {
          setReviewing(false)
        }
      }
      const message = await onSave(text)
      if (message) setError(message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="novel-chapter" aria-label={`第 ${page.index} 页`}>
      <header className="novel-chapter-head">
        <h3>第 {page.index} 页</h3>
        {page.story ? (
          <span className={`novel-badge${page.storySource === 'community' ? ' is-draft' : ''}`}>
            {page.storySource === 'community' ? '社区补写已入选' : '本页故事'}
          </span>
        ) : draft ? (
          <span className="novel-badge is-draft">社区补写 · 本地草稿</span>
        ) : fillins.some((fillin) => fillin.status === 'pending') ? (
          <span className="novel-badge is-draft">社区征集中</span>
        ) : (
          <span className="novel-badge is-gap">故事留白</span>
        )}
      </header>

      <div className="novel-chapter-grid">
        <div className="novel-chapter-media">
          <div className={`novel-thumb${hasThumb ? '' : ' is-empty'}`}>
            {hasThumb ? (
              <PlazaPageImage
                page={page} size={720}
                alt={`《${comic.title}》第 ${page.index} 页`} loading="lazy"
              />
            ) : (
              <span>本页暂无图片</span>
            )}
          </div>
        </div>

        <div className="novel-chapter-main">
      {page.story && (
        <div className="novel-body"><Paragraphs text={page.story} /></div>
      )}

      {!page.story && draft && !editing && (
        <>
          <div className="novel-body"><Paragraphs text={draft} /></div>
          <div className="novel-draft-actions">
            <button type="button" className="btn small ghost" onClick={startEdit}>编辑补写</button>
            <button type="button" className="btn small ghost" onClick={onClearDraft}>清除草稿</button>
          </div>
        </>
      )}

      {fillins.length > 0 && (
        <NovelFillinList
          fillins={fillins}
          pageSettled={Boolean(page.story)}
          onVote={onVote}
          onDelete={onDelete}
        />
      )}

      {!page.story && !draft && !editing && (
        <div className="novel-gap">
          <strong>
            {fillins.length
              ? '这一页还没有正式故事，正在征集社区补写。'
              : '这一页没有故事，章节先留白。'}
          </strong>
          <p>
            {fillins.length
              ? `已有 ${fillins.length} 篇投稿，最先得到 ${FILLIN_ADOPT_THRESHOLD} 个点赞的将成为本页正式故事。你也可以写下自己的版本。`
              : `作者跳过了本页故事，只留下了这一页的画面。来补写这一页的故事，得到 ${FILLIN_ADOPT_THRESHOLD} 个点赞即可入选为正式故事。`}
          </p>
          {fillinsError && published && (
            <p className="novel-gap-error">社区投稿暂时无法加载：{fillinsError}</p>
          )}
          <button type="button" className="btn small" onClick={startEdit}>
            {fillins.length ? '我来投稿' : '补写这一页'}
          </button>
        </div>
      )}

      {editing && (
        <form className="novel-editor" onSubmit={(event) => void submit(event)}>
          <label className="novel-editor-label" htmlFor={`novel-draft-${key}`}>
            补写第 {page.index} 页的故事
          </label>
          <textarea
            id={`novel-draft-${key}`}
            rows={6}
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="看画面猜故事：谁、在哪里、遇到什么、结果如何…"
            autoFocus
          />
          <p className="novel-editor-note">
            {published ? (
              <>
                以 <UserAvatar uid={identity?.uid ?? ''} nickname={identity?.nickname ?? '匿名玩家'} size={16} />{' '}
                {identity?.nickname ?? '匿名玩家'} 投稿，提交后所有玩家可见，并由模型先做第一层审核；
                得到 {FILLIN_ADOPT_THRESHOLD} 个点赞即正式入选为本页故事。
              </>
            ) : '本地草稿：只保存在这台设备；该漫画发布到云端广场后即可提交社区补写。'}
            {' '}当前 {chars} 字{published && chars < MIN_FILLIN_CHARS ? `（至少 ${MIN_FILLIN_CHARS} 字）` : ''}。
          </p>
          {error && <p className="novel-editor-error">{error}</p>}
          <div className="novel-editor-actions">
            <button
              type="button" className="btn small ghost"
              disabled={!ai || generating || submitting}
              title={ai ? `使用 ${ai.model} 看着画面生成` : '请先在漫画创作里选择模型'}
              onClick={() => void generate()}
            >
              {generating ? '生成中…' : 'AI 帮我写'}
            </button>
            <button type="submit" className="btn small" disabled={!text.trim() || submitting || generating}>
              {reviewing ? 'AI 审核中…' : submitting ? '提交中…' : published ? '提交到社区' : '保存草稿'}
            </button>
            <button type="button" className="btn small ghost" onClick={onCancelEdit}>取消</button>
          </div>
        </form>
      )}
        </div>
      </div>
    </section>
  )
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
  const [identity, setIdentity] = useState<AnonymousIdentity | null>(null)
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

  // Every visitor gets an anonymous cloud identity on first community action;
  // resolving it here puts their nickname/avatar in the reader header.
  useEffect(() => {
    if (!published) return
    let cancelled = false
    void ensureCloudUserId()
      .then((uid) => { if (!cancelled) setIdentity(identityFor(uid)) })
      .catch(() => { /* 身份解析失败不影响阅读，投稿时仍会再试 */ })
    return () => { cancelled = true }
  }, [published])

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
      if (editingKey) setEditingKey(null)
      else onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editingKey, onClose])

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
      await setFillinVote(fillin, fillin.votedByMe)
      await refreshFillins()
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

  const storyPages = comic.pages.filter((page) => page.story).length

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
          <button type="button" className="novel-back" onClick={onClose}>‹ 返回</button>
          <div className="novel-title">
            <strong>《{comic.title}》</strong>
            <span>小说 · 共 {comic.pages.length} 页，有故事 {storyPages} 页，留白 {comic.pages.length - storyPages} 页</span>
          </div>
          {identity && (
            <span className="novel-identity" title="你的匿名身份">
              <UserAvatar uid={identity.uid} nickname={identity.nickname} size={22} />
              {identity.nickname}
            </span>
          )}
        </header>

        <div className="novel-scroll">
          <p className="novel-intro">
            这部小说由每一页通过的「本页故事」拼成；空缺的章节是作者留下的白，
            等社区玩家来补写——点开任意留白章节就能写下你的版本，
            得到 {FILLIN_ADOPT_THRESHOLD} 个点赞即成为本页正式故事。
          </p>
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
              identity={identity}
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
    </div>,
    document.body,
  )
}

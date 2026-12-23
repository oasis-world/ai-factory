import { useMemo, useState } from 'react'
import { CardFocusContext, type PageLabel } from './CardFocus'
import { Icon } from './Icon'
import { ComicLogPanel } from './ComicLogPanel'
import { ComicPipeline } from './ComicPipeline'
import { ModelPickerProvider } from './ModelPicker'
import { RouteLink } from './RouteLink'
import { useCardFocusMode } from '../lib/useCardFocusMode'
import { PAGE_SUBMISSION_ADOPT_THRESHOLD } from '../lib/comicPageSubmissions'
import type { useComicS1 } from '../lib/useComicS1'
import { approvedPageRender, currentPageIndex } from '../lib/comicStore'
import { latestVideo } from '../lib/comicVideos'
import '../styles/comic.css'
import '../styles/comic-contribution.css'

interface Props {
  s1: ReturnType<typeof useComicS1>
  /** Full page with its own header/back link; otherwise embedded in the home tab. */
  standalone?: boolean
  /** Jump-in request from the plaza: open this project's editor once. */
  focusProjectId?: string | null
  focusNonce?: number
  /** Leave the contribution workspace back to the plaza shelf. */
  onBackToPlaza?: () => void
}

/** The model-call log is a local-dev diagnostic; never show it in production. */
const IS_LOCALHOST = ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname)

/** The seven-card Comic Factory flow, shared by /comic and the home page. */
export function ComicCreator({ s1, standalone = false, focusProjectId, focusNonce, onBackToPlaza }: Props) {
  const selected = s1.selected
  const [showLogs, setShowLogs] = useState(false)
  const [handledFocusNonce, setHandledFocusNonce] = useState(0)
  // Which project is in edit mode. Only that project reveals the later cards;
  // selecting another project resets back to the overview-only view.
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null)
  const [seenSelectedId, setSeenSelectedId] = useState(selected?.id)

  // Switching projects closes the editor. Adjusting state during render keeps
  // the old project's edit flag from leaking into the newly selected one.
  if (selected?.id !== seenSelectedId) {
    setSeenSelectedId(selected?.id)
    setEditingProjectId(null)
  }
  // Plaza jump-in: land straight in the story editor. Adjusted during render
  // (once per nonce), right after the project-switch reset above.
  if (focusProjectId && focusNonce && focusNonce !== handledFocusNonce
    && selected?.id === focusProjectId) {
    setHandledFocusNonce(focusNonce)
    setEditingProjectId(focusProjectId)
  }
  const storyOpen = !!selected && editingProjectId === selected.id
  const pageLabel = useMemo<PageLabel | null>(() => {
    if (!selected) return null
    // Contribution workspaces are temporary by definition: later cards say
    // 投稿 instead of borrowing the target comic's title/page number.
    if (selected.contributionFor) return { title: '投稿', tail: '' }
    // The closing bracket rides with the page tail so a long name reads
    // 「long name…」第 N 页 instead of swallowing the bracket (and the page).
    return {
      title: `「${selected.title}`,
      tail: `」第 ${currentPageIndex(selected)} 页`,
    }
  }, [selected])
  const pageApproved = !!selected?.pages.some((page) => page.status === 'approved')
  const promptApproved = !!selected?.prompts.some((prompt) => prompt.status === 'approved')
  // Card 06 animates the approved card-05 image, so it unlocks on that approval.
  const imageApproved = !!selected && selected.pages.some((page) =>
    approvedPageRender(selected, page))
  // Card 07 dubs the card-06 clip, so it unlocks once a video exists.
  const videoReady = !!selected && selected.pages.some((page) =>
    latestVideo(selected, page.id))

  // Cards appear only when their input is ready; prev/next arrows follow this list.
  const visibleIds = useMemo(() => {
    const ids = ['project']
    if (!selected) return ids
    ids.push('overview')
    if (!storyOpen) return ids
    ids.push('story')
    // TEMP: 'pages' (card 04) is hidden; approveStory creates the single-panel
    // page at story approval, so prompts still unlock on pageApproved.
    if (pageApproved) ids.push('prompts')
    if (promptApproved) ids.push('images')
    if (imageApproved) ids.push('video')
    if (videoReady) ids.push('voice')
    return ids
  }, [selected, storyOpen, pageApproved, promptApproved, imageApproved, videoReady])

  const { focusedId, motion, focus, advanceTo, restore, next, prev } =
    useCardFocusMode(visibleIds)

  const cardFocus = useMemo(
    () => ({ focusedId, motion, visibleIds, pageLabel, focus, advanceTo, restore, next, prev }),
    [focusedId, motion, visibleIds, pageLabel, focus, advanceTo, restore, next, prev],
  )

  const logButton = IS_LOCALHOST ? (
    <button type="button" className="btn small ghost" onClick={() => setShowLogs(true)}>
      查看调用日志
    </button>
  ) : null

  return (
    <ModelPickerProvider s1={s1}>
      <CardFocusContext.Provider value={cardFocus}>
        <div className={`comic-creator${focusedId ? ' has-focused-card' : ''}`}>
          {standalone ? (
            <header className="page-head">
              <div>
                <RouteLink className="back-link" to="/">
                  <Icon name="back" size={16} /> 返回首页
                </RouteLink>
                <h1 className="page-title">漫画工坊 · 先建项目，再写一页</h1>
                <p className="page-subtitle">
                  建好漫画项目 → 创建第一页 → 写下这一页的故事。后面的分格、提示词、出图与导出（PDF / CBZ / PNG）、视频、配音会按审核进度逐张出现；模型设置集中在弹窗里，默认 qwen4:35b。
                </p>
              </div>
              <div className="comic-head-actions">
                <span className="hero-badge">S1–S7 · 本地优先</span>
                {logButton}
              </div>
            </header>
          ) : (
            <div className="comic-embedded-head">
              <h2 className="plaza-title">漫画创作</h2>
              {logButton}
            </div>
          )}

          {selected?.contributionFor && (
            <div className="contribution-banner" role="note">
              <div className="contribution-banner-text">
                <strong>正在为《{selected.title}》续写新一页（社区投稿）</strong>
                <span>
                  这不是你自己的漫画：成图后点「投稿到社区」，获得 {PAGE_SUBMISSION_ADOPT_THRESHOLD} 票并通过原作者确认，
                  这一页才会正式加入原作。
                </span>
              </div>
              {onBackToPlaza && (
                <button type="button" className="btn small ghost" onClick={onBackToPlaza}>
                  返回漫画广场
                </button>
              )}
            </div>
          )}

          <ComicPipeline
            s1={s1}
            visibleIds={visibleIds}
            onOpenEditor={() => { if (selected) setEditingProjectId(selected.id) }}
            onStartNewPage={() => {
              if (selected) {
                s1.startNewPage(selected.id)
                setEditingProjectId(selected.id)
                // From an enlarged card (e.g. 05 发布成功后点「创建新一页」),
                // land on the new page's story card enlarged: 'images' is
                // about to leave visibleIds, so move focus to 'story' first.
                if (focusedId) advanceTo('story')
              }
            }}
          />

          {showLogs && (
            <ComicLogPanel logs={s1.logs} onClear={s1.clearLogs} onClose={() => setShowLogs(false)} />
          )}
        </div>
      </CardFocusContext.Provider>
    </ModelPickerProvider>
  )
}

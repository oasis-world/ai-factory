import { useCallback, useEffect, useMemo, useState } from 'react'
import { ComicCreator } from '../components/ComicCreator'
import { ComicReader } from '../components/ComicReader'
import { NovelReader } from '../components/NovelReader'
import { Icon } from '../components/Icon'
import { PlazaShelf, type CardOrigin } from '../components/PlazaShelf'
import { VoiceStudio } from '../components/VoiceStudio'
import { StoryStudio } from '../components/StoryStudio'
import { identityFor, type AnonymousIdentity } from '../lib/anonymousIdentity'
import { buildPlaza, type PlazaComic } from '../lib/comicPlaza'
import { COMIC_PUBLISHED_EVENT, ensureCloudUserId } from '../lib/cloudComic'
import { getExistingCloudUserId, listPublicComics } from '../lib/cloudPlazaList'
import { usePlazaProgress } from '../lib/plazaProgress'
import type { FillinAi } from '../lib/novelFillinAi'
import { isSupabaseConfigured } from '../lib/supabaseConfig'
import { useComicS1 } from '../lib/useComicS1'
import { usePlazaNewPage } from '../lib/usePlazaNewPage'
import '../styles/home.css'
import '../styles/plaza.css'

type Tab = 'plaza' | 'create' | 'voice' | 'story'

interface Reading {
  comicId: string
  pageId?: string
  origin?: CardOrigin
}

export default function Home() {
  // One shared Comic Factory state: the plaza and the creator always agree,
  // and a page approved in card 06 appears in the plaza immediately.
  const comic = useComicS1()
  const [tab, setTab] = useState<Tab>('story')
  const [reading, setReading] = useState<Reading | null>(null)
  const [novelComicId, setNovelComicId] = useState<string | null>(null)
  const { progress, mark } = usePlazaProgress()
  const [cloudComics, setCloudComics] = useState<PlazaComic[]>([])
  const refreshCloud = useCallback(() => {
    if (!isSupabaseConfigured()) return
    // Tables may not exist yet on a fresh shared project: stay local-only.
    void listPublicComics().then(setCloudComics).catch(() => setCloudComics([]))
  }, [])
  useEffect(refreshCloud, [refreshCloud])
  useEffect(() => {
    window.addEventListener(COMIC_PUBLISHED_EVENT, refreshCloud)
    return () => window.removeEventListener(COMIC_PUBLISHED_EVENT, refreshCloud)
  }, [refreshCloud])
  const comics = useMemo(() => {
    const local = buildPlaza(comic.projects)
    if (!cloudComics.length) return local
    const byId = new Map(local.map((item) => [item.id, item]))
    // Cloud copy wins for the same project (it is the public, full-res one).
    cloudComics.forEach((item) => byId.set(item.id, item))
    return [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt)
  }, [comic.projects, cloudComics])
  // Local-only comics carry no cloud owner; credit them to the current
  // visitor. Resolved only when some comic actually lacks an author, so a
  // pure browsing visit to an all-cloud shelf mints no anonymous session.
  // The minted uid is the one a later publish reuses, so the avatar matches.
  const [currentAuthor, setCurrentAuthor] = useState<AnonymousIdentity | null>(null)
  const needsLocalAuthor = comics.some((item) => !item.author)
  useEffect(() => {
    if (!needsLocalAuthor || !isSupabaseConfigured() || currentAuthor) return
    let cancelled = false
    void ensureCloudUserId()
      .then((uid) => { if (!cancelled) setCurrentAuthor(identityFor(uid)) })
      .catch(() => { /* 身份解析失败时书架回退到「匿名作者」 */ })
    return () => { cancelled = true }
  }, [needsLocalAuthor, currentAuthor])
  // Existing session only (no mint): knowing whether a cloud comic is mine
  // drives the extensions card (direct creation vs community contribution).
  useEffect(() => {
    if (!isSupabaseConfigured()) return
    let cancelled = false
    void getExistingCloudUserId()
      .then((uid) => { if (!cancelled && uid) setCurrentAuthor(identityFor(uid)) })
      .catch(() => { /* 投稿/投票时仍会再解析身份 */ })
    return () => { cancelled = true }
  }, [])
  // Own comic → its project continues; someone else's → contribution workspace.
  const { focusRequest } = usePlazaNewPage(comic, currentAuthor, setCurrentAuthor)
  const activeComic = reading ? comics.find((item) => item.id === reading.comicId) : undefined
  const novelComic = novelComicId ? comics.find((item) => item.id === novelComicId) : undefined
  // 补写生成/初审共用创作台当前选择的模型（本地 Ollama 或云端 OpenCode）。
  const getProvider = comic.getProvider
  const aiModel = comic.model
  const fillinAi: FillinAi | null = useMemo(() => {
    try {
      const provider = getProvider()
      return aiModel ? { provider, model: aiModel } : null
    } catch {
      return null
    }
  }, [getProvider, aiModel])

  const openComic = (target: PlazaComic, pageId?: string, origin?: CardOrigin) => {
    setReading({ comicId: target.id, pageId, origin })
  }

  return (
    <main className="page-shell home-shell">
      <header className="home-bar">
        <nav className="home-switch" aria-label="首页功能">
          <button
            type="button"
            className={`home-switch-btn${tab === 'plaza' ? ' is-active' : ''}`}
            aria-pressed={tab === 'plaza'}
            onClick={() => setTab('plaza')}
          >
            <Icon name="comic" size={18} />
            <span>漫画广场</span>
          </button>
          <button
            type="button"
            className={`home-switch-btn${tab === 'create' ? ' is-active' : ''}`}
            aria-pressed={tab === 'create'}
            onClick={() => setTab('create')}
          >
            <Icon name="spark" size={18} />
            <span>漫画创作</span>
          </button>
          <button
            type="button"
            className={`home-switch-btn${tab === 'voice' ? ' is-active' : ''}`}
            aria-pressed={tab === 'voice'}
            onClick={() => setTab('voice')}
          >
            <Icon name="voice" size={18} />
            <span>创作音色</span>
          </button>
          <button
            type="button"
            className={`home-switch-btn${tab === 'story' ? ' is-active' : ''}`}
            aria-pressed={tab === 'story'}
            onClick={() => setTab('story')}
          >
            <Icon name="clapper" size={18} />
            <span>创作故事</span>
          </button>
        </nav>
      </header>

      {tab === 'plaza' && (
        <PlazaShelf
          comics={comics}
          progress={progress}
          onOpen={openComic}
          onCreate={() => setTab('create')}
        />
      )}

      {tab === 'create' && (
        <section className="home-create" aria-label="漫画创作">
          <ComicCreator
            s1={comic}
            focusProjectId={focusRequest?.projectId ?? null}
            focusNonce={focusRequest?.nonce}
            onBackToPlaza={() => setTab('plaza')}
          />
        </section>
      )}

      {tab === 'voice' && <VoiceStudio />}

      {/* Keep Story Studio mounted so background narration jobs survive tab switches. */}
      <div hidden={tab !== 'story'}>
        <StoryStudio onGoVoiceStudio={() => setTab('voice')} />
      </div>

      {novelComic && (
        <NovelReader comic={novelComic} ai={fillinAi} onClose={() => setNovelComicId(null)} />
      )}

      {activeComic && (
        <ComicReader
          comic={activeComic}
          startPageId={reading?.pageId}
          origin={reading?.origin}
          paused={Boolean(novelComic)}
          onProgress={(pageId) => mark(activeComic.id, pageId)}
          onOpenNovel={(target) => setNovelComicId(target.id)}
          onClose={() => setReading(null)}
        />
      )}
    </main>
  )
}

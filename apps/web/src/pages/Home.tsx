import { useCallback, useEffect, useMemo, useState } from 'react'
import { ComicCreator } from '../components/ComicCreator'
import { ComicReader } from '../components/ComicReader'
import { NovelReader } from '../components/NovelReader'
import { Icon } from '../components/Icon'
import { PlazaShelf, type CardOrigin } from '../components/PlazaShelf'
import { buildPlaza, type PlazaComic } from '../lib/comicPlaza'
import { COMIC_PUBLISHED_EVENT, listPublicComics } from '../lib/cloudComic'
import { usePlazaProgress } from '../lib/plazaProgress'
import type { FillinAi } from '../lib/novelFillinAi'
import { isSupabaseConfigured } from '../lib/supabaseConfig'
import { useComicS1 } from '../lib/useComicS1'
import '../styles/home.css'
import '../styles/plaza.css'

type Tab = 'plaza' | 'create'

interface Reading {
  comicId: string
  pageId?: string
  origin?: CardOrigin
}

export default function Home() {
  // One shared Comic Factory state: the plaza and the creator always agree,
  // and a page approved in card 06 appears in the plaza immediately.
  const comic = useComicS1()
  const [tab, setTab] = useState<Tab>('plaza')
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
  const activeComic = reading ? comics.find((item) => item.id === reading.comicId) : undefined
  const novelComic = novelComicId ? comics.find((item) => item.id === novelComicId) : undefined
  // 补写生成/初审共用创作台当前选择的模型（本地 Ollama 或云端 Gemma）。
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
        <span className="home-brand">
          <span className="brand-mark"><Icon name="spark" size={18} /></span>
          <span className="brand-name">AI Factory</span>
          <span className="home-brand-tag">Comic</span>
        </span>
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
        </nav>
      </header>

      {tab === 'plaza' ? (
        <PlazaShelf
          comics={comics}
          progress={progress}
          onOpen={openComic}
          onOpenNovel={(target) => setNovelComicId(target.id)}
          onProgress={mark}
          onCreate={() => setTab('create')}
        />
      ) : (
        <section className="home-create" aria-label="漫画创作">
          <ComicCreator s1={comic} />
        </section>
      )}

      {novelComic && (
        <NovelReader comic={novelComic} ai={fillinAi} onClose={() => setNovelComicId(null)} />
      )}

      {activeComic && (
        <ComicReader
          comic={activeComic}
          startPageId={reading?.pageId}
          origin={reading?.origin}
          onProgress={(pageId) => mark(activeComic.id, pageId)}
          onClose={() => setReading(null)}
        />
      )}
    </main>
  )
}

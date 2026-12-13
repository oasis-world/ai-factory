import { useState } from 'react'
import type { AnonymousIdentity } from '../lib/anonymousIdentity'
import { PAGE_SUBMISSION_ADOPT_THRESHOLD } from '../lib/comicPageSubmissions'
import type { PlazaComic } from '../lib/comicPlaza'
import { isSupabaseConfigured } from '../lib/supabaseConfig'
import { ComicPageSubmissions } from './ComicPageSubmissions'
import { Icon, type IconName } from './Icon'

type Group = 'all' | 'visual' | 'text'

interface Extension {
  id: string
  title: string
  desc: string
  icon: IconName
  tone: string
  group: Exclude<Group, 'all'>
}

/** Registry-driven so new production lines only need one entry here. */
const EXTENSIONS: Extension[] = [
  { id: 'novel', title: '小说', desc: '把每页故事拼成小说', icon: 'comic', tone: 'amber', group: 'text' },
  { id: 'video', title: '衍生视频', desc: '剪辑与动态漫', icon: 'play', tone: 'blue', group: 'visual' },
  { id: 'animation', title: '动画片', desc: '分镜动画化', icon: 'frames', tone: 'violet', group: 'visual' },
  { id: 'film', title: '影视剧', desc: '剧本与预告片', icon: 'clapper', tone: 'rose', group: 'visual' },
]

const FILTERS: { id: Group; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'visual', label: '影像' },
  { id: 'text', label: '文字' },
]

interface Props {
  comic: PlazaComic
  currentAuthor: AnonymousIdentity | null
  onOpenNovel: (comic: PlazaComic) => void
  /** Jump into the creator flow to make a new page: directly for my own
   *  comic, or as a community contribution for someone else's. */
  onCreatePage: (comic: PlazaComic) => void
}

/** Community-built works around one comic; 小说 and page contributions are
 *  live, the rest are planned. */
export function ComicExtensions({ comic, currentAuthor, onOpenNovel, onCreatePage }: Props) {
  const [filter, setFilter] = useState<Group>('all')
  const items = EXTENSIONS.filter((item) => filter === 'all' || item.group === filter)
  // Local-only comics are always mine on this device; cloud comics compare
  // the derived author uid with the current visitor's identity.
  const mine = !comic.author
    || Boolean(currentAuthor && comic.author.uid === currentAuthor.uid)
  const published = comic.pages.some((page) => Boolean(page.url))
  const canCreate = mine || isSupabaseConfigured()

  return (
    <section className="ext-panel" aria-label="衍生创作">
      <header className="ext-head">
        <span className="ext-kicker">衍生创作 · 从《{comic.title}》延伸</span>
        <div className="ext-tabs" role="tablist" aria-label="衍生创作分类">
          {FILTERS.map((item) => (
            <button
              key={item.id} type="button" role="tab"
              aria-selected={filter === item.id}
              className={`ext-tab${filter === item.id ? ' is-active' : ''}`}
              onClick={() => setFilter(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      <button
        type="button"
        className="ext-card ext-new-page tone-green"
        disabled={!canCreate}
        title={canCreate
          ? (mine ? '跳到创作台，为这部漫画画下一页' : '跳到创作台，续写一页投稿到社区')
          : '未配置云端，暂不可投稿'}
        onClick={() => onCreatePage(comic)}
      >
        <span className="ext-icon"><Icon name="spark" size={19} /></span>
        <span className="ext-text">
          <strong>{mine ? '创作新一页' : '投稿新一页'}</strong>
          <span>{mine
            ? `直接为《${comic.title}》画下一页`
            : `续写一页到社区 · 满 ${PAGE_SUBMISSION_ADOPT_THRESHOLD} 票 + 作者通过后入册`}</span>
        </span>
        <span className="ext-status">{mine ? '去创作' : '去投稿'}</span>
      </button>

      <div className="ext-grid">
        {items.map((item) => {
          const isNovel = item.id === 'novel'
          return (
            <button
              key={item.id} type="button" disabled={!isNovel}
              className={`ext-card tone-${item.tone}`}
              aria-label={isNovel ? `打开《${comic.title}》的小说` : `${item.title}，规划中`}
              title={isNovel ? '把每页通过的故事拼成整本小说' : '规划中，敬请期待'}
              onClick={isNovel ? () => onOpenNovel(comic) : undefined}
            >
              <span className="ext-icon"><Icon name={item.icon} size={19} /></span>
              <span className="ext-text">
                <strong>{item.title}</strong>
                <span>{item.desc}</span>
              </span>
              <span className="ext-status">{isNovel ? '去读' : '规划中'}</span>
            </button>
          )
        })}
      </div>

      {published && <ComicPageSubmissions comic={comic} currentAuthor={currentAuthor} />}
    </section>
  )
}

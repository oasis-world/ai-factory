import { useState } from 'react'
import type { PlazaComic } from '../lib/comicPlaza'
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
  { id: 'video', title: '衍生视频', desc: '剪辑与动态漫', icon: 'play', tone: 'blue', group: 'visual' },
  { id: 'animation', title: '动画片', desc: '分镜动画化', icon: 'frames', tone: 'violet', group: 'visual' },
  { id: 'film', title: '影视剧', desc: '剧本与预告片', icon: 'clapper', tone: 'rose', group: 'visual' },
  { id: 'novel', title: '小说改编', desc: '扩展世界观', icon: 'comic', tone: 'amber', group: 'text' },
]

const FILTERS: { id: Group; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'visual', label: '影像' },
  { id: 'text', label: '文字' },
]

/** Future community-built works around one comic, shown as compact cards. */
export function ComicExtensions({ comic }: { comic: PlazaComic }) {
  const [filter, setFilter] = useState<Group>('all')
  const items = EXTENSIONS.filter((item) => filter === 'all' || item.group === filter)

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

      <div className="ext-grid">
        {items.map((item) => (
          <button
            key={item.id} type="button" disabled
            className={`ext-card tone-${item.tone}`}
            aria-label={`${item.title}，规划中`}
            title="规划中，敬请期待"
          >
            <span className="ext-icon"><Icon name={item.icon} size={19} /></span>
            <span className="ext-text">
              <strong>{item.title}</strong>
              <span>{item.desc}</span>
            </span>
            <span className="ext-status">规划中</span>
          </button>
        ))}
      </div>
    </section>
  )
}

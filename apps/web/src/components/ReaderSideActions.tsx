import { useEffect, useRef, useState } from 'react'
import type { PlazaComic } from '../lib/comicPlaza'
import { Icon, type IconName } from './Icon'

interface Props {
  comic: PlazaComic
  onOpenNovel: (comic: PlazaComic) => void
  wake: () => void
}

interface SideAction {
  key: string
  label: string
  icon: IconName
}

/** 同一部漫画的其它呈现方式：小说 / 游戏 / 视频 / 动画片 / 影视剧。 */
const ACTIONS: SideAction[] = [
  { key: 'novel', label: '小说', icon: 'comic' },
  { key: 'game', label: '游戏', icon: 'game' },
  { key: 'video', label: '视频', icon: 'video' },
  { key: 'animation', label: '动画片', icon: 'play' },
  { key: 'series', label: '影视剧', icon: 'clapper' },
]

const HINT_MS = 2200

/**
 * Right-hand rail of the immersive reader. It is reader chrome: it fades with
 * everything else after a few seconds of inactivity and wakes on any activity.
 */
export function ReaderSideActions({ comic, onOpenNovel, wake }: Props) {
  const [hint, setHint] = useState('')
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const showHint = (text: string) => {
    setHint(text)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setHint(''), HINT_MS)
  }

  const run = (action: SideAction) => {
    wake()
    if (action.key === 'novel') {
      onOpenNovel(comic)
      return
    }
    showHint(`「${action.label}」正在路上，敬请期待`)
  }

  return (
    <div className="plaza-focus-side" aria-label="把这部漫画变成其它作品">
      <div className="plaza-focus-side-list">
        {ACTIONS.map((action) => (
          <button
            key={action.key}
            type="button"
            className={`plaza-focus-side-btn side-${action.key}`}
            onClick={() => run(action)}
            aria-label={action.label}
          >
            <span className="plaza-focus-side-icon"><Icon name={action.icon} size={18} /></span>
            <span className="plaza-focus-side-label">{action.label}</span>
          </button>
        ))}
      </div>
      {hint && <span className="plaza-focus-side-hint" role="status">{hint}</span>}
    </div>
  )
}

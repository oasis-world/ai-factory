import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { FILLIN_ADOPT_THRESHOLD } from '../lib/comicFillins'
import { Icon } from './Icon'
import '../styles/comic-novel-fillins.css'

export interface Celebration {
  pageIndex: number
  authorName: string
  text: string
}

interface Props {
  comicTitle: string
  celebration: Celebration
  onClose: () => void
}

const CONFETTI = Array.from({ length: 16 }, (_, index) => {
  const hue = (index * 47) % 360
  return {
    left: `${6 + ((index * 29) % 88)}%`,
    delay: `${(index % 5) * 0.35}s`,
    duration: `${2 + (index % 3) * 0.7}s`,
    background: `hsl(${hue} 75% 62%)`,
    round: index % 3 === 0,
  }
})

/** Shown the moment a vote adopts a fill-in as the page's official story. */
export function NovelCelebration({ comicTitle, celebration, onClose }: Props) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const preview = celebration.text.trim()
  return createPortal(
    <div
      className="novel-celebration-overlay"
      onClick={(event) => { if (event.target === event.currentTarget) onClose() }}
    >
      <div className="novel-celebration-card" role="alertdialog" aria-label="补写入选祝贺">
        <div className="novel-confetti" aria-hidden="true">
          {CONFETTI.map((piece, index) => (
            <span
              key={index}
              style={{
                left: piece.left, animationDelay: piece.delay,
                animationDuration: piece.duration, background: piece.background,
                borderRadius: piece.round ? '50%' : '2px',
              }}
            />
          ))}
        </div>
        <div className="novel-celebration-icon">
          <Icon name="spark" size={26} />
        </div>
        <h3>恭喜，入选啦！</h3>
        <p className="novel-celebration-text">
          「{celebration.authorName}」的补写得到了 {FILLIN_ADOPT_THRESHOLD} 个点赞，
          已成为《{comicTitle}》第 {celebration.pageIndex} 页的正式故事。
        </p>
        <p className="novel-celebration-preview">
          {preview.length > 90 ? `${preview.slice(0, 90)}…` : preview}
        </p>
        <button
          type="button" className="btn small novel-celebration-btn"
          autoFocus onClick={onClose}
        >
          太好了
        </button>
      </div>
    </div>,
    document.body,
  )
}

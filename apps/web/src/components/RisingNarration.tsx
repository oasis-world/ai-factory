import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react'
import { splitNarration } from '../lib/storyBookExport'

interface Props {
  audioRef: RefObject<HTMLAudioElement | null>
  narration: string
  duration: number
  playing: boolean
  className?: string
}

/** Narration lines that rise continuously in sync with the audio clock. */
export function RisingNarration({ audioRef, narration, duration, playing, className = '' }: Props) {
  const viewportRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const lineRefs = useRef<(HTMLParagraphElement | null)[]>([])

  const lines = useMemo(() => splitNarration(narration), [narration])
  const weights = useMemo(() => lines.map((line) => Math.max(1, line.length)), [lines])
  const totalWeight = useMemo(() => weights.reduce((sum, weight) => sum + weight, 0), [weights])

  const syncScroll = useCallback(() => {
    const element = audioRef.current
    const viewport = viewportRef.current
    const track = trackRef.current
    if (!element || !viewport || !track || !duration || !totalWeight || !lines.length) return
    const ratio = Math.min(1, Math.max(0, element.currentTime / duration))
    const position = ratio * totalWeight
    let acc = 0
    let index = 0
    let fraction = 0
    for (let i = 0; i < weights.length; i += 1) {
      if (position < acc + weights[i] || i === weights.length - 1) {
        index = i
        fraction = Math.min(1, Math.max(0, (position - acc) / weights[i]))
        break
      }
      acc += weights[i]
    }
    const line = lineRefs.current[index]
    if (!line) return
    const anchor = viewport.clientHeight * (0.74 - 0.34 * ratio)
    const offset = line.offsetTop + fraction * line.offsetHeight - anchor
    track.style.transform = `translate3d(0, ${-Math.round(offset)}px, 0)`
    lineRefs.current.forEach((node, i) => node?.classList.toggle('is-active', i === index))
  }, [audioRef, duration, lines.length, totalWeight, weights])

  useEffect(() => { syncScroll() }, [syncScroll])

  useEffect(() => {
    if (!playing) { syncScroll(); return }
    let frame = 0
    const tick = () => { syncScroll(); frame = requestAnimationFrame(tick) }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing, syncScroll])

  return (
    <div className={`story-reader-window ${className}`} ref={viewportRef} aria-label="旁白文字">
      <div className="story-reader-track" ref={trackRef}>
        {lines.map((line, index) => (
          <p
            key={`${index}-${line.slice(0, 8)}`}
            ref={(node) => { lineRefs.current[index] = node }}
          >
            {line}
          </p>
        ))}
      </div>
    </div>
  )
}

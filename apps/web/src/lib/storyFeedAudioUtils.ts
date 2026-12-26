const skipNextToggleRef = { current: false }

export function isCoarsePointer(): boolean {
  return typeof window !== 'undefined'
    && window.matchMedia('(hover: none), (pointer: coarse)').matches
}

/** Tell iOS Safari (16.4+) this page is media playback, so audio survives lock/silent. */
export function setAudioSessionPlayback(): void {
  const nav = navigator as Navigator & { audioSession?: { type: string } }
  if (nav.audioSession) nav.audioSession.type = 'playback'
}

/** Start playback, falling back to muted autoplay on desktop; mobile waits for a gesture. */
export function startPlayback(element: HTMLAudioElement): void {
  setAudioSessionPlayback()
  const result = element.play()
  if (!result || typeof result.catch !== 'function') return
  result.catch(() => {
    if (isCoarsePointer()) return
    element.muted = true
    void element.play().catch(() => { /* browser still blocks autoplay */ })
    const unmute = () => {
      element.muted = false
      skipNextToggleRef.current = true
      window.removeEventListener('pointerdown', unmute)
      window.removeEventListener('keydown', unmute)
    }
    window.addEventListener('pointerdown', unmute, { once: true })
    window.addEventListener('keydown', unmute, { once: true })
  })
}

export function shouldSkipNextToggle(): boolean {
  if (!skipNextToggleRef.current) return false
  skipNextToggleRef.current = false
  return true
}

/** Don't resume within 2s of the end: that would finish immediately and skip to the next book. */
export function rememberedPosition(remembered: number, duration: number): number {
  if (!Number.isFinite(duration) || duration <= 0) return remembered
  if (remembered >= duration - 2) return 0
  return Math.min(remembered, duration)
}

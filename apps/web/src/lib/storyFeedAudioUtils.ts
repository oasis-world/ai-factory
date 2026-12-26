const skipNextToggleRef = { current: false }

/** Start playback, falling back to muted autoplay + unmute on first gesture. */
export function startPlayback(element: HTMLAudioElement): void {
  const result = element.play()
  if (!result || typeof result.catch !== 'function') return
  result.catch(() => {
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

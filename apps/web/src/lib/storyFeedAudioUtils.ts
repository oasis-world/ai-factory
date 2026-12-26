/** Tell iOS Safari (16.4+) this page is media playback, so audio survives lock/silent. */
export function setAudioSessionPlayback(): void {
  const nav = navigator as Navigator & { audioSession?: { type: string } }
  if (nav.audioSession) nav.audioSession.type = 'playback'
}

/**
 * Start playback with sound. Never fall back to muted autoplay: a muted session
 * cannot unlock background playback and its deferred unmute swallows the first tap.
 */
export function startPlayback(element: HTMLAudioElement): void {
  setAudioSessionPlayback()
  const result = element.play()
  if (!result || typeof result.catch !== 'function') return
  result.catch(() => { /* autoplay blocked; wait for a real user gesture */ })
}

/** Don't resume within 2s of the end: that would finish immediately and skip to the next book. */
export function rememberedPosition(remembered: number, duration: number): number {
  if (!Number.isFinite(duration) || duration <= 0) return remembered
  if (remembered >= duration - 2) return 0
  return Math.min(remembered, duration)
}

export interface CenterOffset {
  transform: string
  x: number
  y: number
}

/**
 * Measure the offset that moves a card to the centre of the visible viewport.
 * The card must already carry the `.is-focused` class so its CSS width and
 * max-height (including the mobile safe-area cap) are what we measure; that
 * keeps the final top/bottom gaps equal instead of centring for a stale size.
 * Transitions and animations must be disabled by the caller before calling
 * this, otherwise their transform would feed back into the measurement.
 */
export function enlargedTransform(element: HTMLElement): CenterOffset {
  const previousTransform = element.style.transform
  element.style.transform = ''
  const rect = element.getBoundingClientRect()
  // visualViewport tracks the area actually on screen on mobile (address bar,
  // pinch zoom); innerHeight can include browser chrome the user cannot see,
  // which would leave the centred card visibly off-centre.
  const viewport = window.visualViewport
  const viewportHeight = viewport?.height ?? window.innerHeight
  const viewportTop = viewport?.offsetTop ?? 0
  const x = window.innerWidth / 2 - (rect.left + rect.width / 2)
  const y = viewportTop + (viewportHeight - rect.height) / 2 - rect.top
  element.style.transform = previousTransform
  return { transform: `translate(${x}px, ${y}px)`, x, y }
}

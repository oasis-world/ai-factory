const FOCUS_WIDTH = 'min(720px, calc(100vw - 40px))'
// Leave 50px of breathing room above and below the enlarged card.
const FOCUS_MAX_HEIGHT = 'calc(100vh - 100px)'

export interface CenterOffset {
  transform: string
  x: number
  y: number
}

/**
 * Measure the offset that moves a card to the viewport centre. Transitions and
 * animations must be disabled by the caller before calling this, otherwise
 * their transform would feed back into the measurement.
 */
export function enlargedTransform(element: HTMLElement, width: string = FOCUS_WIDTH): CenterOffset {
  const previous = {
    transform: element.style.transform,
    width: element.style.width,
    maxHeight: element.style.maxHeight,
  }
  element.style.transform = ''
  element.style.width = width
  element.style.maxHeight = FOCUS_MAX_HEIGHT
  const rect = element.getBoundingClientRect()
  const x = window.innerWidth / 2 - (rect.left + rect.width / 2)
  const y = (window.innerHeight - rect.height) / 2 - rect.top
  element.style.width = previous.width
  element.style.maxHeight = previous.maxHeight
  element.style.transform = previous.transform
  return { transform: `translate(${x}px, ${y}px)`, x, y }
}

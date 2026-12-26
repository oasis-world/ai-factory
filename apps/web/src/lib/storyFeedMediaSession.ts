import { startPlayback } from './storyFeedAudioUtils'
import { coverUrl } from './storyCoverVariant'
import type { StoryFeedBook } from './storyFeedTypes'

interface Track {
  bookId: string
  versionId: string
}

/** Lock-screen / notification metadata and controls (iOS needs re-register on `playing`). */
export function registerMediaSession(
  element: HTMLAudioElement,
  books: StoryFeedBook[],
  track: Track | null,
  jump: (delta: number) => void,
): void {
  const session = navigator.mediaSession
  if (!session || typeof MediaMetadata === 'undefined') return
  const book = books.find((item) => item.id === track?.bookId) ?? books[0]
  if (!book) return
  try {
    const cover = book.cover ? coverUrl(book.cover) : ''
    session.metadata = new MediaMetadata({
      title: book.title,
      artist: book.siteName || '我的故事书',
      album: '有声故事书',
      artwork: cover ? [{ src: cover, sizes: '512x512', type: 'image/png' }] : [],
    })
  } catch { /* metadata unsupported */ }
  session.playbackState = 'playing'
  const bind = (action: MediaSessionAction, handler: (details: MediaSessionActionDetails) => void) => {
    try { session.setActionHandler(action, handler) } catch { /* unsupported action */ }
  }
  bind('play', () => startPlayback(element))
  bind('pause', () => element.pause())
  bind('previoustrack', () => jump(-1))
  bind('nexttrack', () => jump(1))
  bind('seekbackward', (d) => {
    element.currentTime = Math.max(0, element.currentTime - (d.seekOffset ?? 15))
  })
  bind('seekforward', (d) => {
    element.currentTime = Math.min(element.duration || 0, element.currentTime + (d.seekOffset ?? 15))
  })
  bind('seekto', (d) => {
    if (typeof d.seekTime === 'number') {
      element.currentTime = Math.max(0, Math.min(element.duration || d.seekTime, d.seekTime))
    }
  })
  bind('stop', () => { element.pause(); element.currentTime = 0 })
}

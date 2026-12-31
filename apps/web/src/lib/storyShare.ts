/** Share links that open one specific storybook (and voice version) directly. */

import type { StoryFeedBook } from './storyFeedTypes'

/** Canonical public feed used when sharing from local development. */
const PUBLIC_SHARE_ORIGIN = 'https://story-listening.pages.dev'

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(code: string): string {
  const padded = code.replace(/-/g, '+').replace(/_/g, '/')
    + '='.repeat((4 - code.length % 4) % 4)
  const binary = atob(padded)
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

export interface StoryShareTarget {
  bookId: string
  versionId?: string
}

/** `/s/<code>?v=<version>` works both on the standalone feed and the main app. */
export function buildStoryShareUrl(bookId: string, versionId?: string): string {
  const origin = /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname)
    ? PUBLIC_SHARE_ORIGIN
    : window.location.origin
  const query = versionId ? `?v=${encodeURIComponent(versionId)}` : ''
  return `${origin}/s/${toBase64Url(bookId)}${query}`
}

export function parseStoryShare(): StoryShareTarget | null {
  const path = window.location.pathname.replace(/\/+$/, '')
  const match = /(?:^|\/)s\/([A-Za-z0-9_-]+)$/.exec(path)
  const code = match?.[1] || new URLSearchParams(window.location.search).get('book')
    || new URLSearchParams(window.location.search).get('s')
  if (!code) return null
  try {
    const bookId = fromBase64Url(code)
    if (!bookId) return null
    const versionId = new URLSearchParams(window.location.search).get('v') || undefined
    return { bookId, versionId }
  } catch {
    return null
  }
}

export function storyShareText(book: StoryFeedBook): string {
  return `《${book.title}》有声故事书，点开直接听`
}

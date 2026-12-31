import { useEffect, useState } from 'react'
import { loadCloudStoryBookById, loadCloudStoryBooks } from './cloudStoryBookFeed'
import { STORY_BOOKS_UPDATED_EVENT } from './cloudStoryBooks'
import { toAudioVersion } from './storyAudioVersions'
import { coverImageFor } from './storyCoverVariant'
import { loadStoryProjects, STORY_PROJECTS_UPDATED_EVENT } from './storyStore'
import type { StoryFeedBook } from './storyFeedTypes'

function collectBooks(desktop: boolean): StoryFeedBook[] {
  return loadStoryProjects()
    .filter((item) => item.mode === 'book')
    .map((item) => {
      const versions = item.voiceClips.map(toAudioVersion)
      if (!versions.length) return null
      let host = ''
      try { host = new URL(item.url || item.page.url).hostname.replace(/^www\./, '') } catch { /* ignore */ }
      return {
        id: item.id,
        title: item.analysis.title || item.page.title,
        url: item.url || item.page.url,
        siteName: item.page.siteName || host,
        versions,
        activeVersionId: item.activeVoiceId || versions[0].id,
        cover: coverImageFor(item.coverImage, desktop),
        createdAt: item.updatedAt,
      }
    })
    .filter((item): item is StoryFeedBook => item !== null)
}

/** Local projects + public cloud books, plus one linked book outside the recent feed. */
export function useStoryFeedBooks(desktop: boolean, shareBookId: string) {
  const [localBooks, setLocalBooks] = useState<StoryFeedBook[]>(() => collectBooks(desktop))
  const [cloudBooks, setCloudBooks] = useState<StoryFeedBook[]>([])
  const [sharedBook, setSharedBook] = useState<StoryFeedBook | null>(null)

  useEffect(() => {
    const refresh = () => setLocalBooks(collectBooks(desktop))
    refresh()
    window.addEventListener(STORY_PROJECTS_UPDATED_EVENT, refresh)
    return () => window.removeEventListener(STORY_PROJECTS_UPDATED_EVENT, refresh)
  }, [desktop])

  useEffect(() => {
    let alive = true
    const refresh = () => {
      void loadCloudStoryBooks(desktop).then((items) => { if (alive) setCloudBooks(items) })
        .catch(() => { /* cloud optional; local books still work */ })
      if (shareBookId) {
        void loadCloudStoryBookById(shareBookId, desktop).then((item) => {
          if (alive && item) setSharedBook(item)
        }).catch(() => { /* shared book may be local-only */ })
      }
    }
    refresh()
    window.addEventListener(STORY_BOOKS_UPDATED_EVENT, refresh)
    return () => { alive = false; window.removeEventListener(STORY_BOOKS_UPDATED_EVENT, refresh) }
  }, [desktop, shareBookId])

  return { localBooks, cloudBooks, sharedBook }
}

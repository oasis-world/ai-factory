import { useCallback, useMemo, useState } from 'react'
import { deleteCloudStoryBook } from '../lib/cloudStoryBooks'
import { useComicProvider } from '../lib/useComicProvider'
import { StoryCardFocusContext } from '../lib/storyCardFocus'
import { useStoryCardFocusMode } from '../lib/useStoryCardFocusMode'
import {
  loadStoryProjects, saveStoryProjects, upsertStoryProject,
  type StoryProjectRecord, type StoryWorkspaceSnapshot,
} from '../lib/storyStore'
import type { StoryMode } from '../lib/storyTypes'
import { StoryRecentList } from './StoryRecentList'
import { StoryWorkspace } from './StoryWorkspace'
import '../styles/story-button.css'
import '../styles/story-studio.css'
import '../styles/story-mode.css'
import '../styles/story-book.css'
import '../styles/story-card.css'
import '../styles/story-grid.css'
import '../styles/story-recent.css'
import '../styles/story-modal.css'
import '../styles/story-source.css'
import '../styles/story-flow.css'
import '../styles/story-voice-history.css'
import '../styles/story-loading.css'
import '../styles/story-language.css'

/** Home tab 4: saved recent pages + one resumable Story Studio workspace. */
export function StoryStudio({ onGoVoiceStudio }: { onGoVoiceStudio?: () => void }) {
  const provider = useComicProvider()
  const [projects, setProjects] = useState<StoryProjectRecord[]>(() => loadStoryProjects())
  const [activeId, setActiveId] = useState<string | null>(null)
  const [hasPage, setHasPage] = useState(false)
  const [hasCover, setHasCover] = useState(false)
  const [mode, setMode] = useState<StoryMode>('video')
  const [session, setSession] = useState<{
    key: number
    record: StoryProjectRecord | null
    autoFocusUrl: boolean
  }>({ key: 0, record: null, autoFocusUrl: false })

  const hasRecent = projects.length > 0
  const visibleIds = useMemo<readonly string[]>(() => [
    ...(hasRecent ? ['recent'] : []),
    'source',
    ...(hasPage
      ? (mode === 'book'
        ? (hasCover ? ['cover', 'book'] : ['cover'])
        : ['images', 'video', 'voice', 'final'])
      : []),
  ], [hasRecent, hasPage, mode, hasCover])
  const focus = useStoryCardFocusMode(visibleIds)

  const handleSave = useCallback((snapshot: StoryWorkspaceSnapshot) => {
    const id = snapshot.page.url
    setActiveId(id)
    setProjects((prev) => upsertStoryProject(prev, snapshot))
  }, [])

  // Opening a project while enlarged stays enlarged and jumps to the 01 card.
  const openProject = (record: StoryProjectRecord) => {
    const keepEnlarged = Boolean(focus.focusedId)
    setActiveId(record.id)
    setHasPage(true)
    setMode(record.mode === 'book' ? 'book' : 'video')
    setSession((prev) => ({ key: prev.key + 1, record, autoFocusUrl: false }))
    if (keepEnlarged) focus.focus('source')
  }

  const newStory = () => {
    const keepEnlarged = Boolean(focus.focusedId)
    setActiveId(null)
    setHasPage(false)
    setMode('video')
    setSession((prev) => ({ key: prev.key + 1, record: null, autoFocusUrl: true }))
    if (keepEnlarged) focus.focus('source')
  }

  const deleteProject = (id: string) => {
    void deleteCloudStoryBook(id)
    setProjects((prev) => {
      const next = prev.filter((item) => item.id !== id)
      saveStoryProjects(next)
      return next
    })
    if (activeId === id) newStory()
  }

  const recent = projects.length > 0 ? (
    <StoryRecentList
      projects={projects}
      activeId={activeId}
      onOpen={openProject}
      onDelete={deleteProject}
      onNew={newStory}
    />
  ) : null

  return (
    <StoryCardFocusContext.Provider value={focus}>
      {focus.focusedId && <div className="story-focus-backdrop" aria-hidden="true" />}
      <section className="story-studio" aria-label="创作故事">
        <StoryWorkspace
          key={session.key}
          provider={provider}
          initial={session.record}
          mode={mode}
          onMode={setMode}
          onGoVoiceStudio={onGoVoiceStudio}
          onSave={handleSave}
          onPageLoaded={setHasPage}
          onCoverReady={setHasCover}
          autoFocusUrl={session.autoFocusUrl}
          recent={recent}
        />
      </section>
    </StoryCardFocusContext.Provider>
  )
}

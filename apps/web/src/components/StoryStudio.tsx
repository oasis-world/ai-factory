import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { deleteCloudStoryBook } from '../lib/cloudStoryBooks'
import { clearArticleJobs } from '../lib/storyActivity'
import { useComicProvider } from '../lib/useComicProvider'
import { StoryCardFocusContext } from '../lib/storyCardFocus'
import { useStoryCardFocusMode } from '../lib/useStoryCardFocusMode'
import {
  loadActiveStoryId, loadStoryProjects, saveActiveStoryId, saveStoryProjects,
  STORY_PROJECTS_SAVE_ERROR_EVENT, STORY_PROJECTS_UPDATED_EVENT, upsertStoryProject,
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
  const [saveError, setSaveError] = useState('')
  const [session, setSession] = useState<{
    key: number
    record: StoryProjectRecord | null
    autoFocusUrl: boolean
  }>(() => {
    const id = loadActiveStoryId()
    return { key: 0, record: projects.find((item) => item.id === id) ?? null, autoFocusUrl: false }
  })
  const [activeId, setActiveId] = useState<string | null>(() => session.record?.id ?? null)
  const [hasPage, setHasPage] = useState(false)
  const [hasCover, setHasCover] = useState(false)
  const [mode, setMode] = useState<StoryMode>(() => session.record?.mode === 'video' ? 'video' : 'book')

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

  const allowAutoOpenRef = useRef(true)
  useEffect(() => {
    const refresh = () => {
      const next = loadStoryProjects()
      setProjects(next)
      setSaveError('')
      const active = loadActiveStoryId()
      // Only the initial IndexedDB hydration may reopen the saved active story;
      // later updates (e.g. creating a draft while extracting) must not remount
      // the workspace the user is currently editing.
      const allowAutoOpen = allowAutoOpenRef.current
      allowAutoOpenRef.current = false
      setSession((prev) => {
        if (!allowAutoOpen || prev.record || prev.key > 0 || !active) return prev
        const record = next.find((item) => item.id === active)
        return record ? { key: prev.key + 1, record, autoFocusUrl: false } : prev
      })
    }
    const failed = () => setSaveError('本地存储空间不足，未能保存这篇文章。请先删除一些旧记录或清掉浏览器缓存后再提炼。')
    window.addEventListener(STORY_PROJECTS_UPDATED_EVENT, refresh)
    window.addEventListener(STORY_PROJECTS_SAVE_ERROR_EVENT, failed)
    return () => {
      window.removeEventListener(STORY_PROJECTS_UPDATED_EVENT, refresh)
      window.removeEventListener(STORY_PROJECTS_SAVE_ERROR_EVENT, failed)
    }
  }, [])

  const handleSave = useCallback((snapshot: StoryWorkspaceSnapshot) => {
    const next = upsertStoryProject(loadStoryProjects(), snapshot)
    saveStoryProjects(next)
    saveActiveStoryId(snapshot.page.url)
    setActiveId(snapshot.page.url)
    setProjects(loadStoryProjects())
  }, [])

  // Opening a project while enlarged stays enlarged and jumps to the 01 card.
  const openProject = (record: StoryProjectRecord) => {
    const keepEnlarged = Boolean(focus.focusedId)
    saveActiveStoryId(record.id)
    setActiveId(record.id)
    setHasPage(true)
    setMode(record.mode === 'book' ? 'book' : 'video')
    setSession((prev) => ({ key: prev.key + 1, record, autoFocusUrl: false }))
    if (keepEnlarged) focus.focus('source')
  }

  const newStory = () => {
    const keepEnlarged = Boolean(focus.focusedId)
    saveActiveStoryId('')
    setActiveId(null)
    setHasPage(false)
    setMode('book')
    setSession((prev) => ({ key: prev.key + 1, record: null, autoFocusUrl: true }))
    if (keepEnlarged) focus.focus('source')
  }

  const deleteProject = (id: string) => {
    void deleteCloudStoryBook(id)
    clearArticleJobs(id)
    const next = loadStoryProjects().filter((item) => item.id !== id)
    saveStoryProjects(next)
    setProjects(next)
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
        {saveError && <p className="story-error" role="alert">{saveError}</p>}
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

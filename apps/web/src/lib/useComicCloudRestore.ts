import { useEffect, useRef } from 'react'
import { listPublicComics } from './cloudPlazaList'
import { restoreCloudFormalPages } from './comicCloudRestore'
import type { ComicProject } from './comicStore'

/**
 * Best-effort repair on opening a project: if this device's local copy lost
 * a published page's approved render (old regenerate bug), restore it from
 * the cloud plaza copy. Runs once per selected project; failures (offline,
 * unconfigured cloud) leave the local project untouched.
 */
export function useComicCloudRestore(
  projects: ComicProject[], selectedId: string | null,
  update: (next: ComicProject[]) => void,
) {
  const projectsRef = useRef(projects)
  useEffect(() => { projectsRef.current = projects }, [projects])
  const attemptedRef = useRef<string | null>(null)

  useEffect(() => {
    if (!selectedId || attemptedRef.current === selectedId) return
    attemptedRef.current = selectedId
    let cancelled = false
    void (async () => {
      try {
        const comics = await listPublicComics()
        if (cancelled) return
        const comic = comics.find((entry) => entry.id === selectedId)
        if (!comic?.pages.length) return
        const current = projectsRef.current
        const next = current.map((project) => project.id === selectedId
          ? restoreCloudFormalPages(project, comic.pages)
          : project)
        if (next.some((project, index) => project !== current[index])) update(next)
      } catch { /* best effort: the local copy stays as-is */ }
    })()
    return () => { cancelled = true }
  }, [selectedId, update])
}

import { useCallback } from 'react'
import type { ComicProject, ComicSegment } from './comicStore'

/** Segment edit/approve/delete operations shared by the Comic S1 UI. */
export function useComicSegmentActions(
  projects: ComicProject[],
  update: (next: ComicProject[]) => void,
) {
  const patchSegment = useCallback((projectId: string, segmentId: string, patch: Partial<ComicSegment>) => {
    update(projects.map((p) => p.id === projectId
      ? {
          ...p,
          segments: p.segments.map((s) => s.id === segmentId ? { ...s, ...patch } : s),
        }
      : p))
  }, [projects, update])

  const approveSegment = useCallback((projectId: string, segmentId: string) => {
    patchSegment(projectId, segmentId, { status: 'approved' })
  }, [patchSegment])

  const editSegment = useCallback((projectId: string, segmentId: string, text: string) => {
    update(projects.map((p) => p.id === projectId
      ? {
          ...p,
          segments: p.segments.map((s) => s.id === segmentId
            ? { ...s, text, version: s.version + 1, status: 'review' }
            : s),
        }
      : p))
  }, [projects, update])

  const removeSegment = useCallback((projectId: string, segmentId: string) => {
    update(projects.map((p) => p.id === projectId
      ? { ...p, segments: p.segments.filter((s) => s.id !== segmentId) }
      : p))
  }, [projects, update])

  return { approveSegment, editSegment, removeSegment }
}

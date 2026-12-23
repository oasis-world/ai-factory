import { useCallback } from 'react'
import { resolveAnimaStyleId } from '@prompt-engine'
import type { ArtisticStyle } from '@prompt-types'
import type { ComicProject } from './comicStore'
import { restylePrompts } from './comicStyle'

interface StyleBase {
  projects: ComicProject[]
  update: (next: ComicProject[]) => void
  setError: (message: string, scope: 'prompts' | 'images') => void
}

/** Shared card-04/card-05 Anima style switch. */
export function useComicStyle({ projects, update, setError }: StyleBase) {
  return useCallback((
    projectId: string, style: ArtisticStyle, scope: 'prompts' | 'images' = 'prompts',
  ) => {
    const project = projects.find((item) => item.id === projectId)
    if (!project) return
    const styleId = resolveAnimaStyleId(style)
    const result = restylePrompts(project.prompts, project.title, styleId)
    if (result.stale) {
      setError('有手动修改过的提示词，无法自动切换风格；请先在 04 卡重新生成提示词。', scope)
      return
    }
    if (!result.changed && project.style === styleId) return
    setError('', scope)
    update(projects.map((item) => item.id === projectId
      ? {
          ...item,
          style: styleId,
          prompts: result.prompts,
          // Old card-05 renders were made with the previous style; clear them
          // so the new prompt/style pair is rendered cleanly.
          ...(result.changed
            ? { images: [], composed: [], videos: [], videoReference: undefined }
            : {}),
        }
      : item))
  }, [projects, update, setError])
}

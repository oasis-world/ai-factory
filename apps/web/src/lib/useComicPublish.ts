import { useCallback, useState } from 'react'
import {
  cloudComicErrorMessage, COMIC_PUBLISHED_EVENT, publishComicProject,
} from './cloudComic'
import type { ComicProject } from './comicStore'

/** Publish action for the 05 card: copies finished pages to the shared cloud. */
export function useComicPublish() {
  const [publishing, setPublishing] = useState(false)
  const [note, setNote] = useState('')

  const publish = useCallback(async (project: ComicProject) => {
    setPublishing(true)
    setNote('')
    try {
      const count = await publishComicProject(project)
      setNote(`已发布到云端广场（${count} 页），切到漫画广场即可看到。`)
      window.dispatchEvent(new CustomEvent(COMIC_PUBLISHED_EVENT))
    } catch (cause) {
      setNote(cloudComicErrorMessage(cause))
    } finally {
      setPublishing(false)
    }
  }, [])

  return { publishing, note, publish }
}

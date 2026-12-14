import { useCallback, useState } from 'react'
import {
  cloudComicErrorMessage, COMIC_PUBLISHED_EVENT, publishComicProject,
} from './cloudComic'
import {
  PAGE_SUBMISSION_ADOPT_THRESHOLD, submitPageSubmission,
} from './comicPageSubmissions'
import type { ComicProject } from './comicStore'

/**
 * Publish action for the 05 card. Own comics copy finished pages to the
 * shared cloud directly; a contribution workspace instead submits its new
 * page to the target comic's community queue (votes + author approval).
 */
export function useComicPublish() {
  const [publishing, setPublishing] = useState(false)
  const [note, setNote] = useState('')

  const publish = useCallback(async (project: ComicProject): Promise<boolean> => {
    setPublishing(true)
    setNote('')
    try {
      if (project.contributionFor) {
        await submitPageSubmission(project)
        setNote(`已投稿到社区！获得 ${PAGE_SUBMISSION_ADOPT_THRESHOLD} 票并通过原作者确认后，这一页就会正式加入《${project.title}》——进度可在广场该漫画的衍生创作里查看。`)
        return true
      }
      const count = await publishComicProject(project)
      setNote(`已发布到云端广场（${count} 页），切到漫画广场即可看到。`)
      window.dispatchEvent(new CustomEvent(COMIC_PUBLISHED_EVENT))
      return true
    } catch (cause) {
      setNote(cloudComicErrorMessage(cause))
      return false
    } finally {
      setPublishing(false)
    }
  }, [])

  return { publishing, note, publish }
}

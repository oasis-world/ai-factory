import { useState } from 'react'
import { uploadStoryBookToCloud } from './cloudStoryBooks'
import type { StoryCoverImage } from './storyCoverPrompt'
import type { StoryAudioVersion } from './storyTypes'

interface Input {
  id: string
  title: string
  url: string
  siteName: string
  narration: string
  cover?: StoryCoverImage | null
  versions: StoryAudioVersion[]
}

/** Upload the active storybook's audio versions to Supabase, with status notes. */
export function useStoryBookCloudUpload(input: Input) {
  const [uploading, setUploading] = useState(false)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  const upload = async () => {
    if (!input.versions.length || uploading) return
    setError(''); setNote(''); setUploading(true)
    try {
      const count = await uploadStoryBookToCloud(input)
      setNote(`已上传云端（${count} 个语种版本），手机或部署后的网站也能刷到这本书。`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setUploading(false)
    }
  }

  return { uploading, note, error, upload }
}

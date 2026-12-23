import { useCallback, useState } from 'react'
import { newId, type ComicProject } from './comicStore'
import {
  appendVideo, latestVideo, referenceKeyOf, setVideoReference,
} from './comicVideos'
import { fileToDataUrl } from './useComicLocalUpload'
import { putVideoBlob } from './videoBlobStore'
import type { S4Base } from './comicRenderTypes'

const UPLOADABLE_VIDEO = /\.(mp4|webm|mov|m4v)$/i

type UploadBase = Pick<S4Base, 'projects' | 'update' | 'setError'>

/**
 * 06 card: replace the generated clip with a locally uploaded video. The
 * file itself goes to IndexedDB; the record keeps only its key, so the
 * project JSON stays small and page archiving works unchanged.
 */
export function useComicVideoUpload(base: UploadBase) {
  const [uploadingLocalVideo, setUploadingLocalVideo] = useState(false)
  const [uploadingReference, setUploadingReference] = useState(false)

  const uploadLocalVideo = useCallback(async (project: ComicProject, file: File) => {
    if (!file.type.startsWith('video/') && !UPLOADABLE_VIDEO.test(file.name)) {
      base.setError('请选择视频文件（MP4 / WebM / MOV 等）。', 'video')
      return
    }
    const page = project.pages.find((item) => item.status === 'approved')
    if (!page) {
      base.setError('请先审核通过本页故事，再上传本地视频。', 'video')
      return
    }
    setUploadingLocalVideo(true)
    try {
      const blobKey = newId()
      await putVideoBlob(blobKey, file)
      const previous = latestVideo(project, page.id)
      const created = {
        id: newId(), pageId: page.id, sourceImageId: referenceKeyOf(project, page) ?? '',
        promptId: 'local-upload', workflowName: '本地上传', prompt: '',
        videos: [{
          filename: file.name, subfolder: 'local-upload', type: 'local', blobKey,
        }],
        version: (previous?.version ?? 0) + 1,
        createdAt: Date.now(), durationMs: 0,
      }
      base.update(base.projects.map((item) => item.id === project.id
        ? appendVideo(item, created)
        : item))
      base.setError('', 'video')
    } catch (cause) {
      base.setError(
        cause instanceof Error ? cause.message : '本地视频保存失败，请换一个文件重试。', 'video',
      )
    } finally {
      setUploadingLocalVideo(false)
    }
  }, [base])

  /**
   * 06 card: replace the first-frame reference with a locally uploaded image.
   * Stored as a bounded JPEG data URL on the page (like card 05 uploads);
   * card 05's approved render itself is left untouched.
   */
  const uploadReferenceImage = useCallback(async (project: ComicProject, file: File) => {
    if (!file.type.startsWith('image/')) {
      base.setError('请选择图片文件（JPG / PNG / WebP 等）。', 'video')
      return
    }
    const page = project.pages.find((item) => item.status === 'approved')
    if (!page) {
      base.setError('请先审核通过本页故事，再上传参考图。', 'video')
      return
    }
    setUploadingReference(true)
    try {
      const ref = {
        filename: `local-ref-${newId()}.jpg`,
        subfolder: 'local-upload',
        type: 'local',
        dataUrl: await fileToDataUrl(file),
      }
      base.update(base.projects.map((item) => item.id === project.id
        ? setVideoReference(item, { pageId: page.id, ref })
        : item))
      base.setError('', 'video')
    } catch (cause) {
      base.setError(
        cause instanceof Error ? cause.message : '参考图读取失败，请换一张图片重试。', 'video',
      )
    } finally {
      setUploadingReference(false)
    }
  }, [base])

  return {
    uploadingLocalVideo,
    uploadLocalVideo: (project: ComicProject, file: File) =>
      void uploadLocalVideo(project, file),
    uploadingReference,
    uploadReferenceImage: (project: ComicProject, file: File) =>
      void uploadReferenceImage(project, file),
  }
}

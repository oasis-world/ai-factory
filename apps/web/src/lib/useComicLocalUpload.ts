import { useCallback, useState } from 'react'
import {
  newId, type ComicProject, type ComicRenderImage, type ComicRenderImageRef,
} from './comicStore'
import type { S4Base } from './comicRenderTypes'

/** Cap the stored copy so a full-resolution photo fits in localStorage. */
const MAX_EDGE = 1280
const JPEG_QUALITY = 0.9

function loadFileImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => { URL.revokeObjectURL(url); resolve(image) }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('图片读取失败，请换一张图片重试。'))
    }
    image.src = url
  })
}

/** Decode a local file and re-encode it as a bounded JPEG data URL (white bg flattens transparency). */
async function fileToDataUrl(file: File): Promise<string> {
  const image = await loadFileImage(file)
  const scale = Math.min(1, MAX_EDGE / Math.max(image.naturalWidth, image.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('无法创建画布')
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', JPEG_QUALITY)
}

/**
 * 05 card: upload a local image as the whole-page render, replacing any
 * generated one. The record keeps the usual shape and returns to review, so
 * 通过 / 导出 / 发布到广场 all work exactly as for a generated image.
 */
export function useComicLocalUpload(base: Pick<S4Base, 'projects' | 'update' | 'setError'>) {
  const [uploading, setUploading] = useState(false)

  const uploadLocalImage = useCallback(async (project: ComicProject, file: File) => {
    if (!file.type.startsWith('image/')) {
      base.setError('请选择图片文件（JPG / PNG / WebP 等）。', 'images')
      return
    }
    const page = project.pages.find((item) => item.status === 'approved')
    if (!page) {
      base.setError('请先审核通过本页故事，再上传整页图片。', 'images')
      return
    }
    setUploading(true)
    try {
      const dataUrl = await fileToDataUrl(file)
      const previous = project.images.find((image) =>
        image.scope === 'page' && image.panelId === page.id)
      const ref: ComicRenderImageRef = {
        filename: `local-upload-${newId()}.jpg`, subfolder: 'local-upload', type: 'local', dataUrl,
      }
      const created: ComicRenderImage = {
        id: newId(), panelId: page.id, scope: 'page',
        promptId: previous?.promptId ?? 'local-upload',
        workflowName: previous?.workflowName || '本地上传', prompt: previous?.prompt ?? '',
        negativePrompt: previous?.negativePrompt ?? '',
        images: [ref], status: 'review', version: (previous?.version ?? 0) + 1,
        createdAt: Date.now(), durationMs: 0,
      }
      // One whole-page image per page: the upload replaces the generated one.
      base.update(base.projects.map((item) => item.id === project.id
        ? {
            ...item,
            images: [
              ...item.images.filter((image) =>
                !(image.scope === 'page' && image.panelId === page.id)),
              created,
            ],
          }
        : item))
      base.setError('', 'images')
    } catch (cause) {
      base.setError(
        cause instanceof Error ? cause.message : '图片读取失败，请换一张图片重试。', 'images',
      )
    } finally {
      setUploading(false)
    }
  }, [base])

  return { uploading, uploadLocalImage }
}

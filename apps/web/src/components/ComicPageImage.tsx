import { useEffect, useMemo, useState } from 'react'
import { imageUrl } from '../lib/comfyClient'
import { getCachedImage } from '../lib/imageCache'
import type { ComicRenderImageRef } from '../lib/comicStore'

interface Props {
  image: ComicRenderImageRef
  alt: string
  className?: string
  loading?: 'lazy' | 'eager'
}

/**
 * A comic page image served by ComfyUI, with the local 720px cache as an
 * instant placeholder / offline fallback. The full-resolution file replaces
 * the cached copy as soon as it loads.
 */
export function ComicPageImage({ image, alt, className, loading = 'lazy' }: Props) {
  const remote = imageUrl(image)
  const cached = useMemo(() => getCachedImage(image), [image])
  const [loadedUrl, setLoadedUrl] = useState('')
  const [brokenUrl, setBrokenUrl] = useState('')

  useEffect(() => {
    if (!remote) return
    let cancelled = false
    const probe = new Image()
    probe.onload = () => { if (!cancelled) setLoadedUrl(remote) }
    probe.src = remote
    return () => { cancelled = true }
  }, [remote])

  const src = loadedUrl === remote ? remote : (cached || remote)
  if (!src || brokenUrl === src) {
    return <div className={`comic-page-image missing${className ? ` ${className}` : ''}`} aria-label={alt} />
  }
  return (
    <img
      className={`comic-page-image${className ? ` ${className}` : ''}`}
      src={src}
      alt={alt}
      loading={loading}
      decoding="async"
      draggable={false}
      onError={() => setBrokenUrl(src)}
    />
  )
}

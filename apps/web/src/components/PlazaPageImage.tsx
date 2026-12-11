import { useEffect, useState } from 'react'
import { composePage } from '../lib/comicDeliver'
import type { PlazaPage } from '../lib/comicPlaza'
import { ComicPageImage } from './ComicPageImage'

interface Props {
  page: PlazaPage
  /** Target edge for legacy pages composed on demand. */
  size: number
  alt: string
  className?: string
  loading?: 'lazy' | 'eager'
}

type Legacy = NonNullable<PlazaPage['legacy']>

/** Legacy page with no whole-page render: compose it from approved panels. */
function LegacyPageImage({ legacy, size, alt, className }: {
  legacy: Legacy
  size: number
  alt: string
  className?: string
}) {
  const [url, setUrl] = useState('')
  const [failed, setFailed] = useState(false)
  const { page, images } = legacy

  useEffect(() => {
    let cancelled = false
    composePage({ images }, page, size)
      .then((result) => { if (!cancelled) setUrl(result.dataUrl) })
      .catch(() => { if (!cancelled) setFailed(true) })
    return () => { cancelled = true }
  }, [images, page, size])

  const classes = `comic-page-image${className ? ` ${className}` : ''}`
  if (failed) return <div className={`${classes} missing`} aria-label={alt} />
  if (!url) return <div className={`${classes} is-loading`} aria-label={alt} />
  return <img className={classes} src={url} alt={alt} draggable={false} />
}

/**
 * A plaza page image: the model render when available, otherwise a legacy
 * composition built on demand from the page's approved panel images.
 */
export function PlazaPageImage({ page, size, alt, className, loading }: Props) {
  if (page.url) {
    const classes = `comic-page-image${className ? ` ${className}` : ''}`
    const src = size <= 720 && page.thumbUrl ? page.thumbUrl : page.url
    return <img className={classes} src={src} alt={alt} loading={loading} decoding="async" draggable={false} />
  }
  if (page.image) {
    return <ComicPageImage image={page.image} alt={alt} className={className} loading={loading} />
  }
  if (page.legacy) {
    return <LegacyPageImage legacy={page.legacy} size={size} alt={alt} className={className} />
  }
  return <div className={`comic-page-image missing${className ? ` ${className}` : ''}`} aria-label={alt} />
}

import { useEffect } from 'react'
import '../styles/comic-render-lightbox.css'

interface Props {
  url: string
  alt: string
  onClose: () => void
}

/** Full-size image preview overlay; closes on backdrop click or Escape. */
export function ImageLightbox({ url, alt, onClose }: Props) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="render-lightbox" role="dialog" aria-label="图片预览" onClick={onClose}>
      <button
        type="button"
        className="render-lightbox-close"
        aria-label="关闭预览"
        onClick={onClose}
      >
        ×
      </button>
      <img
        src={url}
        alt={alt}
        onClick={(event) => event.stopPropagation()}
      />
    </div>
  )
}

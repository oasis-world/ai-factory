import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import '../styles/comic-render-lightbox.css'

interface Props {
  url: string
  alt: string
  onClose: () => void
}

/** Full-size image preview overlay; closes on backdrop click or Escape. */
export function ImageLightbox({ url, alt, onClose }: Props) {
  useEffect(() => {
    // Portal lives on <body>, so mark it for the page-level focus handlers:
    // Escape / backdrop clicks must close the lightbox, not restore the card.
    document.body.classList.add('has-lightbox')
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.classList.remove('has-lightbox')
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  // Render outside the enlarged card: a transformed ancestor would otherwise
  // become the containing block for position: fixed and misplace the overlay.
  return createPortal(
    <div
      className="render-lightbox"
      role="dialog"
      aria-label="图片预览"
      onClick={onClose}
    >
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
    </div>,
    document.body,
  )
}

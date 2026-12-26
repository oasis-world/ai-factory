import { useEffect, useState } from 'react'
import { imageUrl } from './comfyClient'
import { getCachedImage } from './imageCache'
import type { ComfyOutputImage } from './comfyTypes'
import type { StoryCoverImage } from './storyCoverPrompt'

export const COVER_DESKTOP_BREAKPOINT = 760
const QUERY = `(min-width: ${COVER_DESKTOP_BREAKPOINT}px)`

export function isDesktopScreen(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(QUERY).matches
}

/** Choose the screen-matched variant, falling back to the mobile cover for old projects. */
export function coverImageFor(
  cover: StoryCoverImage | null | undefined, desktop = isDesktopScreen(),
): ComfyOutputImage | null {
  if (!cover) return null
  return (desktop ? cover.desktopImage : cover.image) ?? cover.image
}

/** Prefer an embedded/cache copy so covers survive ComfyUI output cleanup. */
export function coverUrl(image: ComfyOutputImage): string {
  return image.dataUrl || getCachedImage(image) || imageUrl(image)
}

/** Live screen-size signal for switching cover variants on resize. */
export function useDesktopScreen(): boolean {
  const [desktop, setDesktop] = useState(isDesktopScreen)
  useEffect(() => {
    const mq = window.matchMedia(QUERY)
    const onChange = () => setDesktop(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return desktop
}

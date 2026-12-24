import { useEffect, useState, type MouseEvent } from 'react'

export interface ConfirmState {
  id: string
  left: number
  top: number
  above: boolean
}

const WIDTH = 166
const HEIGHT = 86

/** Anchor a small confirmation popover under the clicked delete button. */
export function useConfirmPopover() {
  const [confirm, setConfirm] = useState<ConfirmState | null>(null)

  useEffect(() => {
    if (!confirm) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target : null
      if (target?.closest('.confirm-popover') || target?.closest('.confirm-trigger')) return
      setConfirm(null)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setConfirm(null)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [confirm])

  const toggle = (event: MouseEvent<HTMLButtonElement>, id: string) => {
    if (confirm?.id === id) {
      setConfirm(null)
      return
    }
    const rect = event.currentTarget.getBoundingClientRect()
    const left = Math.max(8, Math.min(window.innerWidth - WIDTH - 8, rect.right - WIDTH))
    const below = rect.bottom + 6
    const above = below + HEIGHT > window.innerHeight - 8
    const top = above ? Math.max(8, rect.top - HEIGHT - 6) : below
    setConfirm({ id, left, top, above })
  }

  return { confirm, toggle, close: () => setConfirm(null) }
}

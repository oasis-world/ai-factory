import {
  useEffect, useId, useMemo, useRef, useState,
  type KeyboardEvent,
} from 'react'
import { useImeEnter } from '../lib/ime'
import {
  ASPECT_RATIOS, aspectRatioOf,
  type AspectRatioId, type AspectRatioOption,
} from '../lib/outputResolution'

interface Props {
  value: AspectRatioId
  onChange: (id: AspectRatioId) => void
}

function glyph(item: AspectRatioOption) {
  const scale = Math.min(22 / item.w, 18 / item.h)
  return {
    width: Math.max(6, Math.round(item.w * scale)),
    height: Math.max(6, Math.round(item.h * scale)),
  }
}

/** Searchable aspect-ratio dropdown; the open panel flows inline (never clipped). */
export function AspectRatioPicker({ value, onChange }: Props) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const ime = useImeEnter()
  const listId = useId()
  const selected = aspectRatioOf(value)

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return [...ASPECT_RATIOS]
    return ASPECT_RATIOS.filter((item) =>
      `${item.label} ${item.ratio} ${item.zh} ${item.name}`.toLowerCase().includes(needle))
  }, [query])

  const coarsePointer = typeof window !== 'undefined'
    && window.matchMedia('(pointer: coarse)').matches

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  const openList = () => {
    setQuery('')
    setActiveIndex(Math.max(0, ASPECT_RATIOS.findIndex((item) => item.label === value)))
    setOpen(true)
  }

  const close = (refocus = true) => {
    setOpen(false)
    setQuery('')
    if (refocus) triggerRef.current?.focus()
  }

  const pick = (id: AspectRatioId) => {
    onChange(id)
    close()
  }

  const onSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (ime.imeConsumesEnter(event)) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!filtered.length) return
      const delta = event.key === 'ArrowDown' ? 1 : -1
      setActiveIndex((index) => (index + delta + filtered.length) % filtered.length)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const item = filtered[activeIndex]
      if (item) pick(item.label)
    }
  }

  const onRootKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape' || !open) return
    event.preventDefault()
    event.stopPropagation()
    close()
  }

  return (
    <div className="resolution-ratio-picker" ref={rootRef} onKeyDown={onRootKeyDown}>
      <button
        ref={triggerRef}
        type="button"
        className={`resolution-ratio-trigger${open ? ' is-open' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => (open ? close(false) : openList())}
      >
        <span className="resolution-glyph" aria-hidden="true">
          <span style={glyph(selected)} />
        </span>
        <span className="resolution-ratio-value">
          <strong>{selected.ratio}</strong>
          <span>{selected.zh} · {selected.name}</span>
        </span>
        <svg className="resolution-ratio-chevron" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div className="resolution-ratio-panel">
          <div className="resolution-ratio-search">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.6-3.6" />
            </svg>
            <input
              ref={searchRef}
              {...ime.imeProps}
              value={query}
              autoFocus={!coarsePointer}
              placeholder="搜索比例，如 16:9 / 宽屏"
              aria-label="搜索画面比例"
              aria-controls={listId}
              aria-activedescendant={filtered[activeIndex]
                ? `${listId}-${activeIndex}` : undefined}
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => {
                setQuery(event.target.value)
                setActiveIndex(0)
              }}
              onKeyDown={onSearchKeyDown}
            />
          </div>
          <ul className="resolution-ratio-list" id={listId} role="listbox" aria-label="画面比例">
            {filtered.length === 0 ? (
              <li className="resolution-ratio-empty">没有匹配的比例</li>
            ) : filtered.map((item, index) => {
              const isSelected = item.label === value
              return (
                <li key={item.label} role="presentation">
                  <button
                    type="button"
                    id={`${listId}-${index}`}
                    role="option"
                    aria-selected={isSelected}
                    className={[
                      'resolution-ratio-option',
                      isSelected ? 'is-selected' : '',
                      index === activeIndex ? 'is-active' : '',
                    ].filter(Boolean).join(' ')}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => pick(item.label)}
                  >
                    <span className="resolution-glyph" aria-hidden="true">
                      <span style={glyph(item)} />
                    </span>
                    <span className="resolution-ratio-option-main">
                      <strong>{item.ratio}</strong>
                      <span>{item.zh}</span>
                    </span>
                    <span className="resolution-ratio-option-en">{item.name}</span>
                    {isSelected && (
                      <svg className="resolution-ratio-check" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M5 12l5 5L19 7" />
                      </svg>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}

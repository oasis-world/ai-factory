import { createContext, useContext } from 'react'

/** Ordered pipeline cards, used for previous/next navigation. */
export const CARD_IDS = [
  'project', 'overview', 'story', 'pages', 'prompts', 'images', 'video',
] as const

export type CardId = typeof CARD_IDS[number]

/** Direction of an in-flight card switch, used for slide animations. */
export interface CardMotion {
  from: string
  to: string
  direction: 1 | -1
}

/** Later-card subtitle: comic name + current page. The name truncates in the
 *  middle when too long; the tail (closing bracket + page) always stays. */
export interface PageLabel {
  /** Comic name incl. opening bracket, e.g. `「…`. Truncates when too long. */
  title: string
  /** Always-visible tail, e.g. `」第 3 页`; empty for 投稿. */
  tail: string
}

/** Which pipeline card is enlarged, shared by the page and every card. */
export interface CardFocus {
  focusedId: string
  motion: CardMotion | null
  /** Cards currently revealed by the progressive flow (prev/next skips hidden ones). */
  visibleIds: readonly string[]
  /** Short label shown on later cards: which project and page is in progress. */
  pageLabel: PageLabel | null
  focus: (id: string) => void
  /** Advance after approval with the same left-out / right-in slide as next(). */
  advanceTo: (id: string) => void
  restore: () => void
  next: () => void
  prev: () => void
}

export const CardFocusContext = createContext<CardFocus>({
  focusedId: '',
  motion: null,
  visibleIds: CARD_IDS,
  pageLabel: null,
  focus: () => {},
  advanceTo: () => {},
  restore: () => {},
  next: () => {},
  prev: () => {},
})

export function useCardFocus(): CardFocus {
  return useContext(CardFocusContext)
}

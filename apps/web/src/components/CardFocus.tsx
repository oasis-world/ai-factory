import { createContext, useContext } from 'react'

/** Ordered pipeline cards, used for previous/next navigation. */
export const CARD_IDS = [
  'project', 'overview', 'story', 'pages', 'prompts', 'images', 'deliver',
] as const

export type CardId = typeof CARD_IDS[number]

/** Direction of an in-flight card switch, used for slide animations. */
export interface CardMotion {
  from: string
  to: string
  direction: 1 | -1
}

/** Which pipeline card is enlarged, shared by the page and every card. */
export interface CardFocus {
  focusedId: string
  motion: CardMotion | null
  /** Cards currently revealed by the progressive flow (prev/next skips hidden ones). */
  visibleIds: readonly string[]
  /** Short label shown on later cards: which project and page is in progress. */
  pageLabel: string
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
  pageLabel: '',
  focus: () => {},
  advanceTo: () => {},
  restore: () => {},
  next: () => {},
  prev: () => {},
})

export function useCardFocus(): CardFocus {
  return useContext(CardFocusContext)
}

import { createContext, useContext } from 'react'

/** Ordered pipeline cards, used for previous/next navigation. */
export const CARD_IDS = [
  'project', 'model', 'outline', 'segments', 'pages', 'prompts', 'images', 'deliver',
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
  focus: (id: string) => void
  restore: () => void
  next: () => void
  prev: () => void
}

export const CardFocusContext = createContext<CardFocus>({
  focusedId: '',
  motion: null,
  focus: () => {},
  restore: () => {},
  next: () => {},
  prev: () => {},
})

export function useCardFocus(): CardFocus {
  return useContext(CardFocusContext)
}

import { createContext, useContext } from 'react'

/** Which pipeline card is enlarged, shared by the page and every card. */
export interface CardFocus {
  focusedId: string
  focus: (id: string) => void
  restore: () => void
}

export const CardFocusContext = createContext<CardFocus>({
  focusedId: '',
  focus: () => {},
  restore: () => {},
})

export function useCardFocus(): CardFocus {
  return useContext(CardFocusContext)
}

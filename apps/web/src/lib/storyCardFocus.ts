import { createContext, useContext } from 'react'

/** Enlarged-card state shared by the Story Studio step cards. */
export interface StoryCardFocus {
  focusedId: string
  /** Width captured before centring, so focus keeps the card's normal width. */
  focusWidth: number
  visibleIds: readonly string[]
  focus: (id: string) => void
  restore: () => void
  next: () => void
  prev: () => void
}

export const StoryCardFocusContext = createContext<StoryCardFocus>({
  focusedId: '',
  focusWidth: 0,
  visibleIds: [],
  focus: () => {},
  restore: () => {},
  next: () => {},
  prev: () => {},
})

export function useStoryCardFocus(): StoryCardFocus {
  return useContext(StoryCardFocusContext)
}

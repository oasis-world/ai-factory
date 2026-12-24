import { useCallback, useState } from 'react'
import { VOICE_IDEAS } from './voiceStudio'
import { readJson, STORAGE_KEYS, storage, writeJson } from './storage'

interface StoredDrafts {
  selectedId: string
  drafts: Record<string, string>
}

const DEFAULT_ID = VOICE_IDEAS[0].id

function ideaText(id: string): string {
  return VOICE_IDEAS.find((item) => item.id === id)?.text ?? VOICE_IDEAS[0].text
}

function readInitial(): StoredDrafts {
  const saved = readJson<Partial<StoredDrafts> | null>(STORAGE_KEYS.voiceDescriptionDrafts, null)
  if (saved && typeof saved === 'object' && saved.drafts && typeof saved.drafts === 'object') {
    const drafts: Record<string, string> = {}
    for (const [id, value] of Object.entries(saved.drafts)) {
      if (typeof value === 'string') drafts[id] = value
    }
    const selectedId = typeof saved.selectedId === 'string' && saved.selectedId
      ? saved.selectedId
      : DEFAULT_ID
    return { selectedId, drafts }
  }
  // Migrate the single draft saved by the previous version.
  const legacy = readJson<unknown>(STORAGE_KEYS.voiceDescriptionDraft, null)
  if (typeof legacy === 'string') {
    const matched = VOICE_IDEAS.find((item) => item.text === legacy)
    const selectedId = matched?.id ?? DEFAULT_ID
    return { selectedId, drafts: { [selectedId]: legacy } }
  }
  return { selectedId: DEFAULT_ID, drafts: {} }
}

/** Per-idea "音色描述" drafts, auto-saved to localStorage. */
export function useVoiceDescriptionDraft() {
  const [initial] = useState(readInitial)
  const [selectedId, setSelectedId] = useState(initial.selectedId)
  const [drafts, setDrafts] = useState(initial.drafts)
  const description = drafts[selectedId] ?? ideaText(selectedId)

  const persist = (nextSelected: string, nextDrafts: Record<string, string>) => {
    writeJson(STORAGE_KEYS.voiceDescriptionDrafts, {
      selectedId: nextSelected,
      drafts: nextDrafts,
    } satisfies StoredDrafts)
    storage.remove(STORAGE_KEYS.voiceDescriptionDraft)
  }

  const setDescription = useCallback((value: string) => {
    setDrafts((prev) => {
      const next = { ...prev, [selectedId]: value }
      persist(selectedId, next)
      return next
    })
  }, [selectedId])

  const selectIdea = useCallback((id: string) => {
    setSelectedId(id)
    setDrafts((prev) => {
      persist(id, prev)
      return prev
    })
  }, [])

  return { description, descriptionId: selectedId, setDescription, selectIdea }
}

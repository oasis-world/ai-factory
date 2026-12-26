import { useCallback, useState } from 'react'
import { readJson, STORAGE_KEYS, storage, writeJson } from './storage'
import { VOICE_IDEAS_BY_LANGUAGE } from './voiceLanguages'
import type { VoiceIdea, VoiceLanguage } from './voiceLanguages'

interface StoredDrafts {
  selectedByLang: Partial<Record<VoiceLanguage, string>>
  drafts: Record<string, string>
}

function defaultIdea(language: VoiceLanguage): VoiceIdea {
  return VOICE_IDEAS_BY_LANGUAGE[language][0]
}

function ideaOf(language: VoiceLanguage, id: string | undefined): VoiceIdea | undefined {
  return VOICE_IDEAS_BY_LANGUAGE[language]?.find((item) => item.id === id)
}

function validId(language: VoiceLanguage, id: string | undefined): string {
  return ideaOf(language, id) ? id! : defaultIdea(language).id
}

function keyOf(language: VoiceLanguage, id: string): string {
  return `${language}:${id}`
}

function isLanguage(value: string): value is VoiceLanguage {
  return Object.prototype.hasOwnProperty.call(VOICE_IDEAS_BY_LANGUAGE, value)
}

function readInitial(): StoredDrafts {
  const saved = readJson<Partial<StoredDrafts> & { selectedId?: string } | null>(
    STORAGE_KEYS.voiceDescriptionDrafts, null,
  )
  if (saved && typeof saved === 'object') {
    const drafts: Record<string, string> = {}
    if (saved.drafts && typeof saved.drafts === 'object') {
      for (const [key, value] of Object.entries(saved.drafts)) {
        if (typeof value === 'string') drafts[key.includes(':') ? key : `mandarin:${key}`] = value
      }
    }
    const selectedByLang: Partial<Record<VoiceLanguage, string>> = {}
    if (saved.selectedByLang && typeof saved.selectedByLang === 'object') {
      for (const [lang, id] of Object.entries(saved.selectedByLang)) {
        if (isLanguage(lang) && typeof id === 'string') selectedByLang[lang] = validId(lang, id)
      }
    }
    // Migrate the pre-language draft shape.
    if (typeof saved.selectedId === 'string' && !selectedByLang.mandarin) {
      selectedByLang.mandarin = validId('mandarin', saved.selectedId)
    }
    return { selectedByLang, drafts }
  }
  const legacy = readJson<unknown>(STORAGE_KEYS.voiceDescriptionDraft, null)
  if (typeof legacy === 'string') {
    const matched = VOICE_IDEAS_BY_LANGUAGE.mandarin.find((item) => item.text === legacy)
    const id = validId('mandarin', matched?.id)
    return { selectedByLang: { mandarin: id }, drafts: { [keyOf('mandarin', id)]: legacy } }
  }
  return { selectedByLang: {}, drafts: {} }
}

/** Per-language, per-idea "音色描述" drafts, auto-saved to localStorage. */
export function useVoiceDescriptionDraft(language: VoiceLanguage) {
  const [stored, setStored] = useState(readInitial)
  const selectedId = validId(language, stored.selectedByLang[language])
  const description = stored.drafts[keyOf(language, selectedId)]
    ?? ideaOf(language, selectedId)?.text
    ?? defaultIdea(language).text

  const persist = useCallback((next: StoredDrafts) => {
    writeJson(STORAGE_KEYS.voiceDescriptionDrafts, next satisfies StoredDrafts)
    storage.remove(STORAGE_KEYS.voiceDescriptionDraft)
  }, [])

  const setDescription = useCallback((value: string) => {
    setStored((prev) => {
      const id = validId(language, prev.selectedByLang[language])
      const next = { ...prev, drafts: { ...prev.drafts, [keyOf(language, id)]: value } }
      persist(next)
      return next
    })
  }, [language, persist])

  const selectIdea = useCallback((id: string) => {
    if (!ideaOf(language, id)) return
    setStored((prev) => {
      const next = { ...prev, selectedByLang: { ...prev.selectedByLang, [language]: id } }
      persist(next)
      return next
    })
  }, [language, persist])

  return { description, descriptionId: selectedId, setDescription, selectIdea }
}

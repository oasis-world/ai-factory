import { useCallback, useState } from 'react'
import { readJson, STORAGE_KEYS, writeJson } from './storage'
import { CUSTOM_TAG_ID } from './voiceStudioDraft'
import { SAMPLE_TEXTS_BY_LANGUAGE } from './voiceLanguages'
import type { VoiceLanguage } from './voiceLanguages'

interface StoredScripts {
  selectedByLang: Partial<Record<VoiceLanguage, string>>
  drafts: Record<string, string>
}

export const sampleTagOf = (index: number) => `sample:${index}`

export function sampleTagIndex(id: string): number | null {
  if (!id.startsWith('sample:')) return null
  const index = Number(id.slice('sample:'.length))
  return Number.isInteger(index) ? index : null
}

function sampleOf(language: VoiceLanguage, id: string | undefined) {
  const index = id === undefined ? null : sampleTagIndex(id)
  return index === null ? undefined : SAMPLE_TEXTS_BY_LANGUAGE[language]?.[index]
}

function defaultOf(language: VoiceLanguage, id: string): string {
  return sampleOf(language, id)?.text ?? ''
}

function validId(language: VoiceLanguage, id: string | undefined): string {
  return id === CUSTOM_TAG_ID || sampleOf(language, id) ? id! : sampleTagOf(0)
}

function keyOf(language: VoiceLanguage, id: string): string {
  return `${language}:${id}`
}

function isLanguage(value: string): value is VoiceLanguage {
  return Object.prototype.hasOwnProperty.call(SAMPLE_TEXTS_BY_LANGUAGE, value)
}

function readInitial(): StoredScripts {
  const saved = readJson<Partial<StoredScripts> | null>(STORAGE_KEYS.voiceAuditionDrafts, null)
  if (!saved || typeof saved !== 'object') return { selectedByLang: {}, drafts: {} }
  const selectedByLang: Partial<Record<VoiceLanguage, string>> = {}
  if (saved.selectedByLang && typeof saved.selectedByLang === 'object') {
    for (const [lang, id] of Object.entries(saved.selectedByLang)) {
      if (isLanguage(lang) && typeof id === 'string') selectedByLang[lang] = validId(lang, id)
    }
  }
  const drafts: Record<string, string> = {}
  if (saved.drafts && typeof saved.drafts === 'object') {
    for (const [key, value] of Object.entries(saved.drafts)) {
      if (typeof value === 'string') drafts[key] = value
    }
  }
  return { selectedByLang, drafts }
}

/** Per-language, per-tag "试听台词" drafts, auto-saved to localStorage. */
export function useVoiceAuditionDraft(language: VoiceLanguage) {
  const [stored, setStored] = useState(readInitial)
  const textId = validId(language, stored.selectedByLang[language])
  const text = stored.drafts[keyOf(language, textId)] ?? defaultOf(language, textId)

  const persist = useCallback((next: StoredScripts) => {
    writeJson(STORAGE_KEYS.voiceAuditionDrafts, next satisfies StoredScripts)
  }, [])

  const setText = useCallback((value: string) => {
    setStored((prev) => {
      const id = validId(language, prev.selectedByLang[language])
      // Editing away from a sample switches the active tag to "自定义".
      const activeId = id !== CUSTOM_TAG_ID && value !== defaultOf(language, id)
        ? CUSTOM_TAG_ID : id
      const next = {
        ...prev,
        selectedByLang: { ...prev.selectedByLang, [language]: activeId },
        drafts: { ...prev.drafts, [keyOf(language, activeId)]: value },
      }
      persist(next)
      return next
    })
  }, [language, persist])

  const selectTag = useCallback((id: string) => {
    const nextId = validId(language, id)
    setStored((prev) => {
      const next = {
        ...prev,
        selectedByLang: { ...prev.selectedByLang, [language]: nextId },
      }
      persist(next)
      return next
    })
  }, [language, persist])

  return { text, textId, setText, selectTag }
}

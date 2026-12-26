import { useState } from 'react'
import { voiceLanguageOf } from './voiceLanguages'
import type { VoiceLanguage } from './voiceLanguages'
import { pickVoiceName } from './voiceNames'
import { loadStudioVoices, saveStudioVoices } from './voiceStudio'
import type { StudioVoice } from './voiceStudio'

/** Local library of saved timbres, their language tags and memorable names. */
export function useVoiceStudioLibrary() {
  const [voices, setVoices] = useState<StudioVoice[]>(() => loadStudioVoices())
  const [latest, setLatest] = useState<StudioVoice | null>(null)
  const [voiceName, setVoiceName] = useState(() =>
    pickVoiceName('mandarin', voices.map((item) => item.title)))

  const usedTitles = voices.map((item) => item.title)
  const languageCounts = voices.reduce<Partial<Record<VoiceLanguage, number>>>((acc, voice) => {
    const id = voiceLanguageOf(voice.language)
    acc[id] = (acc[id] ?? 0) + 1
    return acc
  }, {})

  const add = (voice: StudioVoice) => {
    const lang = voiceLanguageOf(voice.language)
    setLatest(voice)
    setVoiceName(pickVoiceName(lang, [voice.title, ...usedTitles]))
    setVoices((prev) => {
      const next = [voice, ...prev].slice(0, 60)
      saveStudioVoices(next)
      return next
    })
  }

  const remove = (id: string) => {
    setVoices((prev) => {
      const next = prev.filter((item) => item.id !== id)
      saveStudioVoices(next)
      return next
    })
    setLatest((prev) => (prev?.id === id ? null : prev))
  }

  const clearAll = () => {
    setVoices([])
    saveStudioVoices([])
    setLatest(null)
  }

  const rename = (id: string, title: string) => {
    const nextTitle = title.trim()
    if (!nextTitle) return
    setVoices((prev) => {
      const next = prev.map((item) => (item.id === id ? { ...item, title: nextTitle } : item))
      saveStudioVoices(next)
      return next
    })
    setLatest((prev) => (prev?.id === id ? { ...prev, title: nextTitle } : prev))
  }

  const shuffleTitle = (id: string) => {
    const target = voices.find((item) => item.id === id)
    if (!target) return
    const lang = voiceLanguageOf(target.language)
    const others = voices.filter((item) => item.id !== id).map((item) => item.title)
    const title = pickVoiceName(lang, others, target.title)
    rename(id, title)
  }

  return {
    voices, latest, voiceName, setVoiceName,
    usedTitles, languageCounts, add, remove, clearAll, rename, shuffleTitle,
  }
}

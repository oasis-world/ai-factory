import { useEffect, useState } from 'react'
import { loadApprovedVoices, putStudioVoice } from './studioVoiceIdb'
import { voiceLanguageOf } from './voiceLanguages'
import type { VoiceLanguage } from './voiceLanguages'
import { pickVoiceName } from './voiceNames'
import type { StudioVoice } from './voiceStudio'

/** Approved timbres: persisted in IndexedDB + cloud, no longer in localStorage. */
export function useVoiceStudioLibrary() {
  const [voices, setVoices] = useState<StudioVoice[]>([])
  const [latest, setLatest] = useState<StudioVoice | null>(null)
  const [voiceName, setVoiceName] = useState(() => pickVoiceName('mandarin', []))

  useEffect(() => {
    let alive = true
    void loadApprovedVoices().then((items) => {
      if (!alive || !items.length) return
      setVoices(items)
      setVoiceName(pickVoiceName('mandarin', items.map((item) => item.title)))
    })
    return () => { alive = false }
  }, [])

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
    setVoices((prev) => [voice, ...prev].slice(0, 60))
  }

  const remove = (id: string) => {
    setVoices((prev) => prev.filter((item) => item.id !== id))
    setLatest((prev) => (prev?.id === id ? null : prev))
  }

  const clearAll = () => {
    setVoices([])
    setLatest(null)
  }

  const rename = (id: string, title: string): string | undefined => {
    const nextTitle = title.trim()
    if (!nextTitle) return
    const target = voices.find((item) => item.id === id)
    if (target) void putStudioVoice({ ...target, title: nextTitle }).catch(() => {})
    setVoices((prev) => prev.map((item) => (item.id === id ? { ...item, title: nextTitle } : item)))
    setLatest((prev) => (prev?.id === id ? { ...prev, title: nextTitle } : prev))
    return nextTitle
  }

  const shuffleTitle = (id: string): string | undefined => {
    const target = voices.find((item) => item.id === id)
    if (!target) return
    const lang = voiceLanguageOf(target.language)
    const others = voices.filter((item) => item.id !== id).map((item) => item.title)
    return rename(id, pickVoiceName(lang, others, target.title))
  }

  return {
    voices, latest, voiceName, setVoiceName,
    usedTitles, languageCounts, add, remove, clearAll, rename, shuffleTitle,
  }
}

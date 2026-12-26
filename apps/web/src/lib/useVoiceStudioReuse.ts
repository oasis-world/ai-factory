import { useState } from 'react'
import { audioUrl } from './comfyAudio'
import type { StudioVoice, VoiceMode } from './voiceStudio'

/** Reuse a saved voice's audio as the reference clip for cloning. */
export function useVoiceStudioReuse(
  onPickReference: (file: File) => void,
  onMode: (mode: VoiceMode) => void,
  onError: (message: string) => void,
) {
  const [reusingId, setReusingId] = useState('')

  const handleReuse = async (voice: StudioVoice) => {
    if (reusingId) return
    setReusingId(voice.id)
    onError('')
    try {
      const response = await fetch(audioUrl(voice.audio))
      const contentType = response.headers.get('content-type') ?? ''
      if (!response.ok || contentType.includes('text/html')) throw new Error('audio fetch failed')
      const blob = await response.blob()
      const ext = voice.audio.filename.split('.').pop()?.toLowerCase() || 'wav'
      const safeTitle = voice.title.slice(0, 12).replace(/[\\/:*?"<>|]/g, '')
      const file = new File([blob], `参考-${safeTitle || '音色'}.${ext}`, {
        type: blob.type || 'audio/wav',
      })
      onPickReference(file)
      onMode('clone')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch {
      onError('无法读取这个音色作为参考音频，请确认本机 ComfyUI 仍在运行。')
    } finally {
      setReusingId('')
    }
  }

  return { handleReuse, reusingId }
}

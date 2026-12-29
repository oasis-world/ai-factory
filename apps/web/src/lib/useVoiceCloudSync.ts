import { useRef, useState } from 'react'
import { uploadVoiceToCloud } from './cloudVoices'
import { isSupabaseConfigured } from './supabaseConfig'
import type { StudioVoice } from './voiceStudio'

/** Sync an approved timbre to Supabase without blocking the local save. */
export function useVoiceCloudSync() {
  const [uploading, setUploading] = useState(false)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const seq = useRef(0)

  const reset = () => {
    seq.current += 1
    setUploading(false)
    setNote('')
    setError('')
  }

  const sync = async (voice: StudioVoice) => {
    const current = ++seq.current
    setError('')
    if (!isSupabaseConfigured()) {
      setNote('已保存到本地音色库。未配置云端 Supabase，暂未上传云端。')
      return
    }
    setUploading(true)
    setNote('已保存到本地，正在同步到云端音色库…')
    try {
      await uploadVoiceToCloud(voice)
      if (current === seq.current) {
        setNote('已同步到云端音色库，将来的音色画廊可直接展示。')
      }
    } catch (cause) {
      if (current === seq.current) {
        setNote('')
        setError(`已保存到本地，但云端上传失败：${cause instanceof Error ? cause.message : String(cause)}`)
      }
    } finally {
      if (current === seq.current) setUploading(false)
    }
  }

  return { uploading, note, error, reset, sync }
}

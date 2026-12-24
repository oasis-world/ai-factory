import { useCallback, useEffect, useRef, useState } from 'react'
import type { StudioReference } from './voiceStudio'

/** Reference clip for cloning: keeps the preview object URL alive and clean. */
export function useVoiceReference() {
  const [reference, setReference] = useState<StudioReference | null>(null)
  const urlRef = useRef('')

  useEffect(() => () => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current)
  }, [])

  const pickReference = useCallback((file: File) => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    const url = URL.createObjectURL(file)
    urlRef.current = url
    setReference({ file, url })
  }, [])

  const clearReference = useCallback(() => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    urlRef.current = ''
    setReference(null)
  }, [])

  return { reference, pickReference, clearReference }
}

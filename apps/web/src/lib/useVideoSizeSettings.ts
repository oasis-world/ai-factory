import { useEffect, useState } from 'react'
import { snapDimension, type VideoSettings } from './comfyVideoSettings'

function parsePositive(text: string): number | null {
  const value = Number.parseInt(text, 10)
  return Number.isFinite(value) && value > 0 ? value : null
}

/** Largest 1280×720-box size with this aspect (the bound-mode starting point). */
function fittedSize(aspect: number): { width: number; height: number } {
  let width = 1280
  let height = width / aspect
  if (height > 720) { height = 720; width = height * aspect }
  return { width: snapDimension(Math.round(width)), height: snapDimension(Math.round(height)) }
}

interface MeasuredSize { src: string; width: number; height: number }

/**
 * Card-06 size/duration field state. The reference's pixel size is measured
 * from its loaded thumbnail; while binding is on, editing one dimension
 * recomputes the other on that ratio (snapped to 8). Unbound, both free.
 */
export function useVideoSizeSettings(sourceSrc: string) {
  const [bindRatio, setBindRatio] = useState(true)
  const [widthText, setWidthText] = useState('1280')
  const [heightText, setHeightText] = useState('720')
  const [durationText, setDurationText] = useState('5')
  const [measured, setMeasured] = useState<MeasuredSize | null>(null)
  const [sizeReady, setSizeReady] = useState(false)

  // Measure the reference once it loads (state set from the load callback).
  useEffect(() => {
    if (!sourceSrc) return
    let gone = false
    const probe = new Image()
    probe.onload = () => {
      if (!gone && probe.naturalWidth > 0) {
        setMeasured({ src: sourceSrc, width: probe.naturalWidth, height: probe.naturalHeight })
      }
    }
    probe.src = sourceSrc
    return () => { gone = true }
  }, [sourceSrc])

  const refSize = measured && measured.src === sourceSrc
    ? { width: measured.width, height: measured.height }
    : null
  const refAspect = refSize ? refSize.width / refSize.height : null

  // First measured reference sets the starting size inside a 720p box.
  // Adjusting state during render is the React-endorsed one-shot init.
  if (refAspect && !sizeReady) {
    setSizeReady(true)
    const fit = fittedSize(refAspect)
    setWidthText(String(fit.width))
    setHeightText(String(fit.height))
  }

  const onWidthChange = (text: string) => {
    setWidthText(text)
    const value = parsePositive(text)
    if (bindRatio && refAspect && value) {
      setHeightText(String(snapDimension(Math.round(value / refAspect))))
    }
  }
  const onHeightChange = (text: string) => {
    setHeightText(text)
    const value = parsePositive(text)
    if (bindRatio && refAspect && value) {
      setWidthText(String(snapDimension(Math.round(value * refAspect))))
    }
  }
  const onBindChange = (checked: boolean) => {
    setBindRatio(checked)
    const width = parsePositive(widthText)
    if (checked && refAspect && width) {
      setHeightText(String(snapDimension(Math.round(width / refAspect))))
    }
  }
  const currentSettings = (): VideoSettings => ({
    width: parsePositive(widthText) ?? 1280,
    height: parsePositive(heightText) ?? 720,
    durationSec: parsePositive(durationText) ?? 5,
  })

  return {
    bindRatio, widthText, heightText, durationText, refSize,
    onWidthChange, onHeightChange, onDurationChange: setDurationText,
    onBindChange, currentSettings,
  }
}

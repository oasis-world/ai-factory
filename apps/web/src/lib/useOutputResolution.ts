import { useEffect, useMemo, useState } from 'react'
import {
  changeAspectRatio, changeHeight, changeMegapixels, changeWidth,
  normalizeOutputResolution, stepResolutionMegapixels,
  type AspectRatioId, type OutputResolution,
} from './outputResolution'
import { readJson, STORAGE_KEYS, writeJson } from './storage'

export interface ResolutionActions {
  setAspectRatio: (id: AspectRatioId) => void
  setMegapixels: (value: number) => void
  stepMegapixels: (delta: number) => void
  setWidth: (value: number) => void
  setHeight: (value: number) => void
}

/** Persisted output-size control for the 05 card. */
export function useOutputResolution() {
  const [resolution, setResolution] = useState<OutputResolution>(() =>
    normalizeOutputResolution(readJson<unknown>(STORAGE_KEYS.renderResolution, null)))

  useEffect(() => {
    writeJson(STORAGE_KEYS.renderResolution, resolution)
  }, [resolution])

  const actions = useMemo<ResolutionActions>(() => ({
    setAspectRatio: (id: AspectRatioId) => {
      setResolution((prev) => changeAspectRatio(prev, id))
    },
    setMegapixels: (value: number) => {
      setResolution((prev) => changeMegapixels(prev, value))
    },
    stepMegapixels: (delta: number) => {
      setResolution((prev) => stepResolutionMegapixels(prev, delta))
    },
    setWidth: (value: number) => {
      setResolution((prev) => changeWidth(prev, value))
    },
    setHeight: (value: number) => {
      setResolution((prev) => changeHeight(prev, value))
    },
  }), [])

  return { resolution, actions }
}

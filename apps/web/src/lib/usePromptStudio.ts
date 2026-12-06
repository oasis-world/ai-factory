import { useCallback, useEffect, useState } from 'react'
import {
  composeEnglishPrompt,
  createOllamaProvider,
  createPromptEngine,
} from '@prompt-engine'
import type { ExpandedPrompt, PromptRequest } from '@prompt-types'

const engine = createPromptEngine(createOllamaProvider())

export type StudioStatus = 'idle' | 'loading' | 'ready' | 'error'

function toMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

/** One engine instance for the Studio; swapping providers happens here only. */
export function usePromptStudio() {
  const [models, setModels] = useState<string[]>([])
  const [model, setModel] = useState('')
  const [status, setStatus] = useState<StudioStatus>('idle')
  const [result, setResult] = useState<ExpandedPrompt | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    engine.listModels()
      .then((list) => {
        if (!active) return
        setModels(list)
        setModel(list.find((name) => name.startsWith('qwen4:35b')) ?? list[0] ?? '')
      })
      .catch((cause: unknown) => {
        if (active) setError(toMessage(cause))
      })
    return () => { active = false }
  }, [])

  const refreshModels = useCallback(async () => {
    try {
      const list = await engine.listModels()
      setModels(list)
      if (!list.includes(model)) setModel(list[0] ?? '')
      setError('')
    } catch (cause: unknown) {
      setError(toMessage(cause))
    }
  }, [model])

  const generate = useCallback(async (request: PromptRequest) => {
    if (!model) {
      setError('请先在上方选择一个本地模型')
      return
    }
    setStatus('loading')
    setError('')
    try {
      const expanded = await engine.expand(request, model)
      setResult(expanded)
      setStatus('ready')
    } catch (cause: unknown) {
      setError(toMessage(cause))
      setStatus('error')
    }
  }, [model])

  const updateField = useCallback((field: keyof ExpandedPrompt, value: string) => {
    setResult((prev) => prev ? { ...prev, [field]: value } : prev)
  }, [])

  const updateDetails = useCallback((value: string) => {
    const details = value.split(/[\n,，]/).map((item) => item.trim()).filter(Boolean)
    setResult((prev) => prev ? { ...prev, details } : prev)
  }, [])

  const recompose = useCallback(() => {
    setResult((prev) => prev ? { ...prev, englishPrompt: composeEnglishPrompt(prev) } : prev)
  }, [])

  return {
    models, model, setModel, refreshModels, status, result, error,
    generate, updateField, updateDetails, recompose,
  }
}

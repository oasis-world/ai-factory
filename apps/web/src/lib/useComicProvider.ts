import { useCallback, useEffect, useState } from 'react'
import {
  createOpenAICompatibleProvider, GEMMA_PRESETS, GOOGLE_OPENAI_BASE,
} from '@comic'
import { createOllamaChatProvider } from '@prompt-engine/providers/ollama'
import type { LLMProvider } from '@llm'

export interface CloudConfig {
  baseUrl: string
  apiKey: string
  model: string
}

const CLOUD_KEY = 'ai-factory-comic-cloud-v1'
const DEFAULT_CLOUD: CloudConfig = {
  baseUrl: GOOGLE_OPENAI_BASE,
  apiKey: '',
  model: GEMMA_PRESETS[0].model,
}

function loadCloud(): CloudConfig {
  try {
    const raw = localStorage.getItem(CLOUD_KEY)
    return raw ? { ...DEFAULT_CLOUD, ...JSON.parse(raw) } : DEFAULT_CLOUD
  } catch {
    return DEFAULT_CLOUD
  }
}

function toMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

/** Provider selection shared by all Comic Factory stages. */
export function useComicProvider() {
  const [localModels, setLocalModels] = useState<string[]>([])
  const [localModel, setLocalModel] = useState('')
  const [providerKind, setProviderKind] = useState<'local' | 'cloud'>('local')
  const [cloud, setCloud] = useState<CloudConfig>(loadCloud)
  const [error, setError] = useState('')

  const applyModels = useCallback((models: string[]) => {
    setLocalModels(models)
    setLocalModel((current) =>
      models.includes(current) ? current
        : models.find((m) => m.startsWith('qwen4:35b')) ?? models[0] ?? '')
  }, [])

  const refreshModels = useCallback(async () => {
    try {
      applyModels(await createOllamaChatProvider().listModels())
      setError('')
    } catch (cause: unknown) {
      setError(toMessage(cause))
    }
  }, [applyModels])

  useEffect(() => {
    let active = true
    createOllamaChatProvider().listModels()
      .then((models) => { if (active) applyModels(models) })
      .catch((cause: unknown) => { if (active) setError(toMessage(cause)) })
    return () => { active = false }
  }, [applyModels])

  useEffect(() => {
    try { localStorage.setItem(CLOUD_KEY, JSON.stringify(cloud)) } catch { /* ignore */ }
  }, [cloud])

  const provider = useCallback((): LLMProvider => {
    if (providerKind === 'cloud') {
      if (!cloud.apiKey.trim()) throw new Error('请先在「云端模型」里填写 Gemini API Key')
      return createOpenAICompatibleProvider({
        id: 'google',
        label: 'Google Gemma 4',
        baseUrl: cloud.baseUrl,
        apiKey: cloud.apiKey,
      })
    }
    if (!localModel) throw new Error('请先在左侧选择一个本地模型')
    return createOllamaChatProvider()
  }, [providerKind, cloud, localModel])

  return {
    localModels, localModel, setLocalModel, providerKind, setProviderKind,
    cloud, setCloud, error, setError, refreshModels, provider,
    model: providerKind === 'cloud' ? cloud.model : localModel,
  }
}

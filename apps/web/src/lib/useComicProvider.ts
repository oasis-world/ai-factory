import { useCallback, useEffect, useState } from 'react'
import {
  createOpenAICompatibleProvider, OPENCODE_GO_BASE, OPENCODE_PRESETS,
} from '@comic'
import { createOllamaChatProvider } from '@prompt-engine/providers/ollama'
import type { LLMProvider } from '@llm'
import { readJson, STORAGE_KEYS, writeJson } from './storage'
import {
  OPENCODE_PROXY_BASE, opencodeProxyHeaders, probeOpencodeServer,
} from './opencodeClient'

export interface CloudConfig {
  baseUrl: string
  apiKey: string
  model: string
}

export type ProviderKind = 'local' | 'cloud'

const DEFAULT_CLOUD: CloudConfig = {
  baseUrl: OPENCODE_GO_BASE,
  apiKey: '',
  model: OPENCODE_PRESETS[0].model,
}

function loadCloud(): CloudConfig {
  const saved = readJson<Partial<CloudConfig> | null>(STORAGE_KEYS.cloudConfig, null)
  if (!saved) return DEFAULT_CLOUD
  // Settings saved for the old Gemini/Gemma cloud must not leak into the
  // OpenCode defaults (a Gemini key would only draw 401s from OpenCode).
  const legacy = saved.baseUrl?.includes('generativelanguage')
    || saved.model?.startsWith('gemma-')
  return legacy ? DEFAULT_CLOUD : { ...DEFAULT_CLOUD, ...saved }
}

function toMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

/**
 * Provider selection shared by all Comic Factory stages.
 *
 * Local Ollama is preferred when it answers. When it does not (not running,
 * or a cloud/Vercel deployment with no localhost Ollama at all) and a cloud
 * OpenCode model is usable — the server proxy has a key, or the user typed
 * one for local debugging — the selection auto-switches to the cloud model
 * so the UI shows and uses Hy4 flash instead of a dead local picker. A
 * manual tab switch in the settings always wins over the auto-switch.
 */
export function useComicProvider() {
  const [localModels, setLocalModels] = useState<string[]>([])
  const [localModel, setLocalModel] = useState('')
  /** null until the user picks a tab themselves; auto-fallback fills in. */
  const [manualKind, setManualKind] = useState<ProviderKind | null>(null)
  const [cloud, setCloud] = useState<CloudConfig>(loadCloud)
  const [error, setError] = useState('')
  /** null while the first local probe is still in flight. */
  const [localOk, setLocalOk] = useState<boolean | null>(null)
  /** null while the server-proxy probe is still in flight. */
  const [serverCloud, setServerCloud] = useState<boolean | null>(null)

  const setProviderKind = useCallback((kind: ProviderKind) => {
    setManualKind(kind)
  }, [])

  const applyModels = useCallback((models: string[]) => {
    setLocalModels(models)
    setLocalModel((current) =>
      models.includes(current) ? current
        : models.find((m) => m.startsWith('qwen4:35b')) ?? models[0] ?? '')
  }, [])

  // A deployed build has no localhost Ollama by construction: probing it
  // failing is expected (the cloud auto-fallback covers it), so the raw
  // connection error is only surfaced in local development.
  const localProbeFailed = useCallback((cause: unknown) => {
    setLocalOk(false)
    setError(import.meta.env.DEV ? toMessage(cause) : '')
  }, [])

  const refreshModels = useCallback(async () => {
    try {
      const models = await createOllamaChatProvider().listModels()
      applyModels(models)
      setLocalOk(models.length > 0)
      if (models.length) setError('')
    } catch (cause: unknown) {
      localProbeFailed(cause)
    }
  }, [applyModels, localProbeFailed])

  useEffect(() => {
    let active = true
    probeOpencodeServer().then((configured) => {
      if (active) setServerCloud(configured)
    })
    createOllamaChatProvider().listModels()
      .then((models) => {
        if (!active) return
        applyModels(models)
        setLocalOk(models.length > 0)
        if (models.length) setError('')
      })
      .catch((cause: unknown) => {
        if (active) localProbeFailed(cause)
      })
    return () => { active = false }
  }, [applyModels, localProbeFailed])

  useEffect(() => {
    writeJson(STORAGE_KEYS.cloudConfig, cloud)
  }, [cloud])

  // Auto-fallback, derived rather than effected: with no manual choice yet,
  // an unusable local model and a usable cloud model mean the picker (and
  // everything built on it) runs on the cloud provider. A manual tab pick
  // always wins; if Ollama comes back, the fallback releases on its own.
  const cloudUsable = serverCloud === true || cloud.apiKey.trim() !== ''
  const autoSwitched = manualKind === null && localOk === false && cloudUsable
  const providerKind: ProviderKind = manualKind ?? (autoSwitched ? 'cloud' : 'local')
  // The local probe error is noise once the cloud fallback is serving.
  const displayError = providerKind === 'cloud' && localOk === false ? '' : error

  const provider = useCallback((): LLMProvider => {
    if (providerKind === 'cloud') {
      // Server proxy holds the Go key (Supabase Secret / dev .env.local);
      // the browser only ever talks to /api/opencode.
      if (serverCloud) {
        return createOpenAICompatibleProvider({
          id: 'opencode',
          label: 'OpenCode Hy4 flash',
          baseUrl: OPENCODE_PROXY_BASE,
          apiKey: '',
          extraHeaders: opencodeProxyHeaders(),
          // Hy4 flash at high reasoning effort can return empty content on
          // long S3 prompts; the provider retries with reasoning off.
          retryReasoningEffort: 'none',
        })
      }
      if (!cloud.apiKey.trim()) {
        throw new Error(
          '云端 OpenCode 未配置：请填写 OpenCode Go API Key（本地调试），'
          + '或在服务端设置 OPENCODE_API_KEY。',
        )
      }
      return createOpenAICompatibleProvider({
        id: 'opencode',
        label: 'OpenCode Hy4 flash',
        baseUrl: cloud.baseUrl,
        apiKey: cloud.apiKey,
        retryReasoningEffort: 'none',
      })
    }
    if (!localModel) throw new Error('请先在左侧选择一个本地模型')
    return createOllamaChatProvider()
  }, [providerKind, cloud, localModel, serverCloud])

  return {
    localModels, localModel, setLocalModel, providerKind, setProviderKind,
    cloud, setCloud, error: displayError, setError, refreshModels, provider,
    serverCloud: serverCloud === true, autoSwitched,
    model: providerKind === 'cloud' ? cloud.model : localModel,
  }
}

export type ProviderState = ReturnType<typeof useComicProvider>

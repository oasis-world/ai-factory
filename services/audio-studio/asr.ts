/** Optional local ASR verification for synthesized segments (mlx-whisper or openai-whisper). */

import { execFile } from 'node:child_process'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { charErrorRate, normalizeForAsr } from './quality.ts'

const exec = promisify(execFile)
/** Set AUDIO_STUDIO_ASR=off to skip text verification. */
const LANG: Record<string, string> = {
  mandarin: 'zh', cantonese: 'zh', 'en-us': 'en', 'en-gb': 'en', ja: 'ja', ko: 'ko',
}

// Mandarin prompt nudges whisper to emit Simplified Chinese and punctuation.
const ZH_PROMPT = '以下是普通话的句子。'

const MLX_SCRIPT = `import json, sys, mlx_whisper
audio, model, lang = sys.argv[1], sys.argv[2], sys.argv[3]
kw = {'path_or_hf_repo': model}
if lang: kw['language'] = lang
if lang == 'zh': kw['initial_prompt'] = '${ZH_PROMPT}'
r = mlx_whisper.transcribe(audio, **kw)
print(json.dumps({'text': r.get('text', '')}, ensure_ascii=False))
`

const WHISPER_SCRIPT = `import json, sys, whisper
audio, model, lang = sys.argv[1], sys.argv[2], sys.argv[3]
m = whisper.load_model(model)
prompt = '${ZH_PROMPT}' if lang == 'zh' else None
r = m.transcribe(audio, language=lang or None, fp16=False, initial_prompt=prompt)
print(json.dumps({'text': r.get('text', '')}, ensure_ascii=False))
`

interface AsrBackend { python: string; kind: 'mlx' | 'whisper'; model: string }

let backendPromise: Promise<AsrBackend | null> | null = null

async function importable(python: string, module: string): Promise<boolean> {
  try {
    await exec(python, ['-c', `import ${module}`], { timeout: 30_000 })
    return true
  } catch { return false }
}

async function findBackend(): Promise<AsrBackend | null> {
  if (process.env.AUDIO_STUDIO_ASR === 'off') return null
  const explicitModel = process.env.AUDIO_STUDIO_ASR_MODEL
  const candidates = [
    process.env.AUDIO_STUDIO_ASR_PYTHON,
    join(process.cwd(), 'data', 'eval', 'asr-venv', 'bin', 'python'),
    // ComfyUI Desktop's bundled venv already ships openai-whisper + torch.
    join(homedir(), 'ComfyUI-Installs', 'ComfyUI', 'ComfyUI', '.venv', 'bin', 'python3'),
    'python3',
  ].filter((item): item is string => !!item)
  for (const python of candidates) {
    if (await importable(python, 'mlx_whisper')) {
      return { python, kind: 'mlx', model: explicitModel || 'mlx-community/whisper-small-mlx' }
    }
    if (await importable(python, 'whisper')) {
      return { python, kind: 'whisper', model: explicitModel || 'base' }
    }
  }
  return null
}

/** True when a local whisper interpreter is available (cached). */
export function asrAvailable(): Promise<boolean> {
  backendPromise ??= findBackend()
  return backendPromise.then((value) => value !== null)
}

export interface AsrCheck { text: string; cer: number; ratio: number }

/** Transcribe a take and compare it with the source text; null when ASR is off/unavailable. */
export async function transcribeAndCompare(
  file: string, expected: string, language: string, signal?: AbortSignal,
): Promise<AsrCheck | null> {
  backendPromise ??= findBackend()
  const backend = await backendPromise
  if (!backend) return null
  try {
    const script = backend.kind === 'mlx' ? MLX_SCRIPT : WHISPER_SCRIPT
    const { stdout } = await exec(
      backend.python,
      ['-c', script, file, backend.model, LANG[language] ?? ''],
      // Generous first-call timeout: the model may need to download once.
      { timeout: 300_000, maxBuffer: 4 * 1024 * 1024, signal },
    )
    const line = stdout.trim().split('\n').pop() || '{}'
    const data = JSON.parse(line) as { text?: string }
    const text = (data.text ?? '').trim()
    const expectedLen = Math.max(1, normalizeForAsr(expected).length)
    return { text, cer: charErrorRate(expected, text), ratio: normalizeForAsr(text).length / expectedLen }
  } catch {
    return null
  }
}

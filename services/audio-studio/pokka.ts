/** Local Pokka 1.1 (Rust/Metal) TTS bridge: one persistent Python worker. */

import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash, randomUUID } from 'node:crypto'

const WORKER_PATH = fileURLToPath(new URL('./pokka_worker.py', import.meta.url))
const DEFAULT_TIMEOUT_MS = 10 * 60 * 1000
const VOICE_DIR = resolve(process.cwd(), 'data', 'audio-studio', 'pokka-voices')
const VOICE_KEY = /^[a-f0-9]{16,64}\.[a-z0-9]{2,5}$/

/** Persist one uploaded reference clip for Pokka voice cloning; returns its content-keyed name. */
export async function savePokkaVoice(bytes: Uint8Array, ext: string): Promise<string> {
  const cleanExt = ['wav', 'mp3', 'flac', 'm4a', 'ogg', 'opus', 'aac'].includes(ext) ? ext : 'wav'
  const key = `${createHash('sha256').update(bytes).digest('hex').slice(0, 32)}.${cleanExt}`
  await mkdir(VOICE_DIR, { recursive: true })
  await writeFile(join(VOICE_DIR, key), bytes)
  return key
}

/** Resolve an uploaded voice key to an absolute path (rejects anything not written by savePokkaVoice). */
export function pokkaVoiceFilePath(key: string): string {
  if (!VOICE_KEY.test(key)) throw new Error('Pokka 克隆参考音频标识无效。')
  const file = join(VOICE_DIR, key)
  if (!existsSync(file)) throw new Error('Pokka 克隆参考音频不存在，请重新生成配音。')
  return file
}

export interface PokkaLang { lang: string; variety?: string }

const LANG_MAP: Record<string, PokkaLang> = {
  mandarin: { lang: 'zh' },
  cantonese: { lang: 'yue' },
  'en-us': { lang: 'en', variety: 'en-US' },
  'en-gb': { lang: 'en', variety: 'en-GB' },
  ja: { lang: 'ja' },
  ko: { lang: 'ko' },
}

export function pokkaLang(language: string): PokkaLang {
  return LANG_MAP[language] ?? { lang: language || 'zh' }
}

export interface PokkaSynthRequest {
  text: string
  /** Built-in Pokka voice id (unused when voiceFile is provided). */
  voice?: string
  /** Absolute path of a reference clip to clone via encode_voice. */
  voiceFile?: string
  language: string
  out: string
  temp?: number
  maxPauseSec?: number
  timeoutMs?: number
  signal?: AbortSignal
}

interface Pending {
  resolve: (result: { durationSec: number }) => void
  reject: (cause: Error) => void
  timer: NodeJS.Timeout
}

function resolvePython(): string {
  const explicit = process.env.AUDIO_STUDIO_POKKA_PYTHON
  const candidates = [
    explicit,
    join(process.cwd(), 'data', 'venvs', 'pokka', 'bin', 'python'),
    join(process.cwd(), 'data', 'venvs', 'pokka', 'bin', 'python3'),
  ].filter((item): item is string => !!item)
  return candidates.find((item) => existsSync(item)) ?? ''
}

class PokkaWorker {
  private proc: ChildProcessWithoutNullStreams
  private ready: Promise<void>
  private pending = new Map<string, Pending>()
  private buffer = ''
  private stderrTail = ''
  private dead = false

  constructor(python: string) {
    this.proc = spawn(python, [WORKER_PATH], {
      cwd: process.cwd(),
      env: { ...process.env, PYTHONUNBUFFERED: '1' },
      stdio: ['pipe', 'pipe', 'pipe'],
    })
    this.ready = new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error('Pokka 模型加载超时（5 分钟）。首次运行可能需要下载约 500MB 权重。'))
        this.kill()
      }, 5 * 60 * 1000)
      this.readyResolve = () => { clearTimeout(timer); resolve() }
      this.readyReject = (err) => { clearTimeout(timer); reject(err) }
    })
    // Avoid unhandled rejection when nobody is awaiting `ready` yet.
    this.ready.catch(() => { /* consumed by callers */ })
    this.proc.stdout.setEncoding('utf8')
    this.proc.stdout.on('data', (chunk: string) => this.onData(chunk))
    this.proc.stderr.setEncoding('utf8')
    this.proc.stderr.on('data', (chunk: string) => {
      this.stderrTail = (this.stderrTail + chunk).slice(-2000)
    })
    this.proc.on('error', (cause) => this.fail(new Error(`无法启动 Pokka Python：${cause.message}`)))
    this.proc.on('exit', (code) => {
      if (!this.dead) this.fail(new Error(`Pokka 进程退出（code ${code ?? 'null'}）：${this.stderrTail.slice(-300)}`))
    })
  }

  private readyResolve!: () => void
  private readyReject!: (cause: Error) => void

  private onData(chunk: string): void {
    this.buffer += chunk
    let index = this.buffer.indexOf('\n')
    while (index >= 0) {
      const line = this.buffer.slice(0, index).trim()
      this.buffer = this.buffer.slice(index + 1)
      index = this.buffer.indexOf('\n')
      if (!line) continue
      try { this.onMessage(JSON.parse(line) as { ready?: boolean; error?: string; id?: string; ok?: boolean; duration_sec?: number }) }
      catch { this.stderrTail = (this.stderrTail + line).slice(-2000) }
    }
  }

  private onMessage(msg: { ready?: boolean; error?: string; id?: string; ok?: boolean; duration_sec?: number }): void {
    if (typeof msg.ready === 'boolean') {
      if (msg.ready) this.readyResolve()
      else this.readyReject(new Error(msg.error || 'Pokka 加载失败'))
      return
    }
    const id = msg.id
    if (!id) return
    const entry = this.pending.get(id)
    if (!entry) return
    this.pending.delete(id)
    clearTimeout(entry.timer)
    if (msg.ok) entry.resolve({ durationSec: Number(msg.duration_sec ?? 0) })
    else entry.reject(new Error(msg.error || 'Pokka 合成失败'))
  }

  private fail(cause: Error): void {
    if (this.dead) return
    this.dead = true
    this.readyReject(cause)
    for (const entry of this.pending.values()) {
      clearTimeout(entry.timer)
      entry.reject(cause)
    }
    this.pending.clear()
    this.kill()
  }

  get alive(): boolean { return !this.dead }

  kill(): void {
    this.dead = true
    try { this.proc.kill('SIGKILL') } catch { /* already gone */ }
  }

  async synthesize(req: PokkaSynthRequest): Promise<{ durationSec: number }> {
    await this.ready
    if (this.dead) throw new Error('Pokka 进程不可用')
    const { lang, variety } = pokkaLang(req.language)
    const id = randomUUID()
    const timeoutMs = req.timeoutMs ?? DEFAULT_TIMEOUT_MS
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`Pokka 合成超时（${Math.round(timeoutMs / 1000)} 秒）。`))
        this.kill()
      }, timeoutMs)
      this.pending.set(id, { resolve, reject, timer })
      const onAbort = () => {
        if (!this.pending.delete(id)) return
        clearTimeout(timer)
        reject(new Error('已取消'))
        this.kill()
      }
      if (req.signal?.aborted) { onAbort(); return }
      req.signal?.addEventListener('abort', onAbort, { once: true })
      const payload = {
        id, text: req.text, lang, variety: variety ?? null,
        voice: req.voice ?? null, voice_file: req.voiceFile ?? null, out: req.out,
        temp: req.temp ?? 0.25, max_pause_seconds: req.maxPauseSec ?? 0.6,
      }
      this.proc.stdin.write(JSON.stringify(payload) + '\n', (cause) => {
        if (cause) { onAbort() }
      })
    })
  }
}

let worker: PokkaWorker | null = null

/** Synthesize one segment to a 24 kHz mono WAV file with the persistent Pokka worker. */
export async function pokkaSynthesize(req: PokkaSynthRequest): Promise<{ durationSec: number }> {
  if (!worker || !worker.alive) {
    const python = resolvePython()
    if (!python) {
      throw new Error('未找到 Pokka 运行环境：请在项目根目录执行 /opt/homebrew/bin/python3.12 -m venv data/venvs/pokka && data/venvs/pokka/bin/pip install pokka-tts==1.2.0')
    }
    worker = new PokkaWorker(python)
  }
  const current = worker
  try {
    return await current.synthesize(req)
  } catch (cause) {
    if (worker === current && !current.alive) worker = null
    throw cause
  }
}

/** Stop the shared worker (e.g. on cancellation) so the next call reloads it. */
export function resetPokkaWorker(): void {
  worker?.kill()
  worker = null
}

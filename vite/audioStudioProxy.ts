import { createReadStream } from 'node:fs'
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { extname, join, resolve } from 'node:path'
import type { Plugin } from 'vite'
import { setComfyBase } from '../services/audio-studio/comfy.ts'
import { listOllamaModels, setOllamaBase } from '../services/audio-studio/ollama.ts'
import { AudioStudioRunner, type StudioStore } from '../services/audio-studio/runner.ts'
import { savePokkaVoice } from '../services/audio-studio/pokka.ts'
import type { AudioStudioJob, CreateJobRequest } from '../services/audio-studio/types.ts'
import { ffmpegTools } from './audioStudioFfmpeg.ts'

const BASE_DIR = resolve(process.cwd(), 'data', 'audio-studio')
const safe = (name: string) => /^[A-Za-z0-9._-]+$/.test(name) ? name : ''

function jobDir(id: string): string {
  return join(BASE_DIR, 'jobs', safe(id))
}

const store: StudioStore = {
  async saveJob(job) {
    const dir = jobDir(job.id)
    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, 'job.json'), JSON.stringify(job, null, 2))
  },
  async saveAudio(jobId, filename, bytes) {
    const dir = jobDir(jobId)
    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, safe(filename)), bytes)
  },
  audioAbsPath(jobId, filename) {
    return join(jobDir(jobId), safe(filename))
  },
}

async function loadSavedJobs(): Promise<AudioStudioJob[]> {
  try {
    const dir = join(BASE_DIR, 'jobs')
    const entries = await readdir(dir, { withFileTypes: true })
    const parsed = await Promise.all(entries.filter((e) => e.isDirectory()).map(async (e) => {
      try { return JSON.parse(await readFile(join(dir, e.name, 'job.json'), 'utf8')) as AudioStudioJob }
      catch { return null }
    }))
    return parsed
      .filter((job): job is AudioStudioJob => !!job && typeof job.id === 'string')
      .sort((a, b) => b.createdAt - a.createdAt)
  } catch { return [] }
}

function send(res: ServerResponse, status: number, data: unknown): void {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(data))
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(Buffer.from(chunk as Uint8Array))
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown : {}
}

const MAX_VOICE_BYTES = 40 * 1024 * 1024
async function readRawBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of req) {
    const buf = Buffer.from(chunk as Uint8Array)
    total += buf.length
    if (total > MAX_VOICE_BYTES) throw new Error('参考音频过大（上限 40MB）。')
    chunks.push(buf)
  }
  return Buffer.concat(chunks)
}

/** Serve job audio with HTTP Range support so long MP3s are seekable in browsers. */
async function sendAudioFile(
  req: IncomingMessage, res: ServerResponse, file: string, jobId: string,
): Promise<void> {
  const ext = extname(file).toLowerCase()
  const total = (await stat(file)).size
  const mime = ext === '.mp3' ? 'audio/mpeg'
    : ext === '.m4a' ? 'audio/mp4'
      : ext === '.opus' || ext === '.ogg' ? 'audio/ogg' : 'audio/wav'
  res.setHeader('Content-Type', mime)
  res.setHeader('Content-Disposition', `inline; filename="${jobId}${ext}"`)
  res.setHeader('Accept-Ranges', 'bytes')
  if (!total) {
    res.statusCode = 200
    res.setHeader('Content-Length', '0')
    res.end()
    return
  }
  const range = req.headers.range?.trim() ?? ''
  const match = range ? /^bytes=(\d*)-(\d*)$/.exec(range) : null
  let start = 0
  let end = total - 1
  if (match) {
    if (match[1]) {
      start = Number(match[1])
      end = match[2] ? Math.min(total - 1, Number(match[2])) : total - 1
    } else {
      start = Math.max(0, total - Number(match[2] || 0))
    }
    if (!Number.isFinite(start) || !Number.isFinite(end) || start >= total || end < start) {
      res.statusCode = 416
      res.setHeader('Content-Range', `bytes */${total}`)
      res.end()
      return
    }
  }
  res.statusCode = match ? 206 : 200
  if (match) res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`)
  res.setHeader('Content-Length', String(end - start + 1))
  if (req.method === 'HEAD') { res.end(); return }
  await new Promise<void>((resolve, reject) => {
    const stream = createReadStream(file, { start, end })
    stream.once('error', reject)
    stream.once('end', () => resolve())
    stream.pipe(res)
  })
}

/** Local long-form TTS API called by Story Studio, mounted at `/api/audio-studio`. */
export function audioStudioProxy(): Plugin {
  setComfyBase(process.env.AUDIO_STUDIO_COMFY_URL || 'http://127.0.0.1:8188')
  setOllamaBase(process.env.AUDIO_STUDIO_OLLAMA_URL || 'http://127.0.0.1:11434')
  const segmentTimeoutMs = Number(process.env.AUDIO_STUDIO_SEGMENT_TIMEOUT_MS) || 150 * 1000
  const runner = new AudioStudioRunner(store, ffmpegTools, segmentTimeoutMs)
  let hydrated: Promise<void> | null = null
  const ensureHydrated = () => {
    if (!hydrated) hydrated = loadSavedJobs().then((jobs) => runner.restore(jobs))
    return hydrated
  }

  return {
    name: 'audio-studio-proxy',
    configureServer(server) {
      server.middlewares.use('/api/audio-studio', async (req: IncomingMessage, res: ServerResponse) => {
        try {
          await ensureHydrated()
          const url = new URL(req.url ?? '/', 'http://localhost')
          const path = url.pathname.replace(/\/$/, '')
          const method = req.method ?? 'GET'
          if (method === 'GET' && path === '/health') {
            return send(res, 200, { ok: true, models: await listOllamaModels() })
          }
          if (method === 'GET' && path === '/models') {
            return send(res, 200, { models: await listOllamaModels() })
          }
          if (method === 'GET' && path === '/jobs') {
            return send(res, 200, { jobs: runner.list() })
          }
          if (method === 'POST' && path === '/jobs') {
            return send(res, 201, { job: runner.create(await readBody(req) as CreateJobRequest) })
          }
          if (method === 'POST' && path === '/pokka/voices') {
            const bytes = await readRawBody(req)
            if (!bytes.length) return send(res, 400, { error: '参考音频为空' })
            const ext = String(url.searchParams.get('ext') || 'wav').toLowerCase()
            return send(res, 201, { key: await savePokkaVoice(new Uint8Array(bytes), ext) })
          }
          const match = /^\/jobs\/([A-Za-z0-9_-]+)(\/.*)?$/.exec(path)
          if (match) {
            const job = runner.get(match[1])
            if (!job) return send(res, 404, { error: '任务不存在' })
            const sub = match[2] ?? ''
            if (method === 'GET' && !sub) return send(res, 200, { job })
            if (method === 'POST' && sub === '/cancel') {
              return send(res, 200, { ok: runner.cancel(job.id), job })
            }
            if ((method === 'GET' || method === 'HEAD') && sub === '/audio' && job.audioFile) {
              return await sendAudioFile(req, res, store.audioAbsPath(job.id, job.audioFile), job.id)
            }
          }
          send(res, 404, { error: 'Not found' })
        } catch (cause) {
          send(res, 500, { error: cause instanceof Error ? cause.message : String(cause) })
        }
      })
    },
  }
}

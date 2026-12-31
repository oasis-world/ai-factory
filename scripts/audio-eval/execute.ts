/** Sequential job execution + anchor generation for the long-form audio eval. */

import { access, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { AudioStudioRunner } from '../../services/audio-studio/runner.ts'
import type { StudioStore } from '../../services/audio-studio/runner.ts'
import { buildSegmentGraph } from '../../services/audio-studio/graph.ts'
import {
  downloadAudio, loadWorkflowGraph, submitGraph, uploadAudio, waitForAudio,
} from '../../services/audio-studio/comfy.ts'
import type { AudioStudioJob, VoiceIdentity } from '../../services/audio-studio/types.ts'
import { ffmpegTools } from '../../vite/audioStudioFfmpeg.ts'
import {
  ANCHOR_DIR, ANCHOR_TEXT, BASE_IDENTITY, ENGINES, JOBS_DIR, MANIFEST_FILE,
  readArticle, splitChapters, type RunSpec,
} from './matrix.ts'

export interface ManifestEntry { jobIds: string[]; status: string; updatedAt: number; error?: string }
export interface Manifest { anchor?: VoiceIdentity; entries: Record<string, ManifestEntry> }

const safe = (name: string): string => (/^[A-Za-z0-9._-]+$/.test(name) ? name : '')

const store: StudioStore = {
  async saveJob(job) {
    const dir = join(JOBS_DIR, safe(job.id))
    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, 'job.json'), JSON.stringify(job, null, 2))
  },
  async saveAudio(jobId, filename, bytes) {
    const dir = join(JOBS_DIR, safe(jobId))
    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, safe(filename)), bytes)
  },
  audioAbsPath(jobId, filename) {
    return join(JOBS_DIR, safe(jobId), safe(filename))
  },
}

export async function loadManifest(): Promise<Manifest> {
  try {
    const raw = JSON.parse(await readFile(MANIFEST_FILE, 'utf8')) as Partial<Manifest>
    return { anchor: raw.anchor, entries: raw.entries ?? {} }
  } catch {
    return { entries: {} }
  }
}

export async function saveManifest(manifest: Manifest): Promise<void> {
  await mkdir(join(MANIFEST_FILE, '..'), { recursive: true })
  await writeFile(MANIFEST_FILE, JSON.stringify(manifest, null, 2))
}

async function exists(path: string): Promise<boolean> {
  try { await access(path); return true } catch { return false }
}

/** Synthesize one article-prose anchor take and upload it as a ComfyUI reference. */
export async function generateAnchor(base: VoiceIdentity): Promise<VoiceIdentity> {
  const template = await loadWorkflowGraph(base.workflowPath)
  const built = buildSegmentGraph(
    template, base,
    { text: ANCHOR_TEXT, cue: '', index: 0, seed: base.seed, speed: 1 },
    base.workflowPath,
  )
  console.log('[anchor] synthesizing article-prose anchor take…')
  const promptId = await submitGraph(built.graph, `eval-anchor-${Date.now()}`)
  const ref = await waitForAudio(promptId, undefined, 10 * 60 * 1000)
  const bytes = await downloadAudio(ref)
  const ext = ref.filename.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'wav'
  await mkdir(ANCHOR_DIR, { recursive: true })
  const local = join(ANCHOR_DIR, `anchor-${base.engine}-${Date.now()}.${ext}`)
  await writeFile(local, bytes)
  const uploaded = await uploadAudio(bytes, `eval-anchor-${base.engine}-${Date.now()}.${ext}`)
  console.log(`[anchor] saved ${local}, uploaded as ${uploaded}`)
  return {
    ...base,
    id: `eval-anchor-${Date.now()}`,
    referenceFile: uploaded,
    referenceText: ANCHOR_TEXT,
  }
}

async function waitForJob(runner: AudioStudioRunner, id: string): Promise<AudioStudioJob> {
  let last = ''
  while (true) {
    await new Promise((resolve) => setTimeout(resolve, 2000))
    const job = runner.get(id)
    if (!job) throw new Error(`job ${id} disappeared`)
    const line = `${job.status} ${job.progress.done}/${job.progress.total} ${job.stage}`
    if (line !== last) { console.log(`  [${id}] ${line}`); last = line }
    if (job.status === 'done' || job.status === 'error' || job.status === 'cancelled') return job
  }
}

export interface RunOptions { force?: boolean; analyzeOnly?: boolean }

export async function runSpecs(specs: RunSpec[], opts: RunOptions): Promise<Manifest> {
  const manifest = await loadManifest()
  if (opts.analyzeOnly) return manifest
  const needsAnchor = specs.some((s) => s.ref === 'anchor')
  if (needsAnchor && (!manifest.anchor || opts.force)) {
    manifest.anchor = await generateAnchor(BASE_IDENTITY)
    await saveManifest(manifest)
  }
  const runner = new AudioStudioRunner(store, ffmpegTools)
  for (const item of specs) {
    const previous = manifest.entries[item.key]
    if (!opts.force && previous?.status === 'done') {
      const dirs = previous.jobIds.map((id) => join(JOBS_DIR, safe(id), 'job.json'))
      const present = (await Promise.all(dirs.map(exists))).every(Boolean)
      if (present) { console.log(`[skip] ${item.key} (done: ${previous.jobIds.join(', ')})`); continue }
    }
    const article = await readArticle(item.article)
    const texts = item.chapters ? splitChapters(article, item.chapters) : [article]
    const base = item.ref === 'anchor' ? manifest.anchor! : BASE_IDENTITY
    const identity: VoiceIdentity = {
      ...base,
      engine: item.engine,
      engineLabel: ENGINES[item.engine].engineLabel,
      workflowPath: ENGINES[item.engine].workflowPath,
    }
    const jobIds: string[] = []
    let status = 'running'
    let error: string | undefined
    console.log(`[run] ${item.key} · ${texts.length} job(s) · ${texts.map((t) => t.length).join('/')} chars`)
    for (const text of texts) {
      const job = runner.create({
        identity, text, outputFormat: 'opus',
        chunkTarget: item.chunkTarget, speed: item.speed, expressive: true,
      })
      jobIds.push(job.id)
      manifest.entries[item.key] = { jobIds: [...jobIds], status: 'running', updatedAt: Date.now() }
      await saveManifest(manifest)
      const finished = await waitForJob(runner, job.id)
      if (finished.status !== 'done') {
        status = finished.status
        error = finished.error ?? finished.stage
        break
      }
    }
    if (status === 'running') status = 'done'
    manifest.entries[item.key] = { jobIds, status, updatedAt: Date.now(), error }
    await saveManifest(manifest)
    console.log(`[${status}] ${item.key} → ${jobIds.join(', ')}${error ? ` · ${error}` : ''}`)
  }
  return manifest
}

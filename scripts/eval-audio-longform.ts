/**
 * Long-form narration eval harness (round 1).
 *
 * Usage:
 *   node scripts/eval-audio-longform.ts            # run pending jobs, then analyze
 *   node scripts/eval-audio-longform.ts --dry-run  # print matrix without running
 *   node scripts/eval-audio-longform.ts --analyze-only
 *   node scripts/eval-audio-longform.ts --force    # rerun every new job
 *
 * Requires local ComfyUI (and Ollama for VoxCPM2 cues); ComfyUI executes
 * eval jobs sequentially in the background while this script polls.
 */

import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { loadManifest, runSpecs } from './audio-eval/execute.ts'
import {
  HISTORY, HISTORY_JOBS_DIR, JOBS_DIR, ROUND_DIR, SPECS, historyMeta,
  readArticle, specMeta, splitChapters,
} from './audio-eval/matrix.ts'
import { analyzeJob, combineTakes } from './audio-eval/metrics.ts'
import type { EvalRow } from './audio-eval/metrics.ts'
import { renderReport } from './audio-eval/report.ts'
import type { FailedRun } from './audio-eval/report.ts'

function stamp(): string {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`
}

async function dryRun(): Promise<void> {
  for (const item of SPECS) {
    const text = await readArticle(item.article)
    const chunks = item.chapters ? splitChapters(text, item.chapters) : [text]
    console.log(`${item.key} · ${item.label} · ${chunks.length} job(s): ${chunks.map((c) => c.length).join('/')} chars`)
  }
}

async function collectRows(): Promise<{ rows: EvalRow[]; failed: FailedRun[] }> {
  const manifest = await loadManifest()
  const rows: EvalRow[] = []
  const failed: FailedRun[] = []
  for (const item of SPECS) {
    const entry = manifest.entries[item.key]
    if (!entry || entry.status !== 'done') {
      failed.push({ key: item.key, status: entry?.status ?? 'not-run', error: entry?.error })
      continue
    }
    console.log(`[analyze] ${item.key} (${entry.jobIds.length} job(s))`)
    const meta = specMeta(item)
    if (item.chapters) {
      const parts: EvalRow[] = []
      for (const jobId of entry.jobIds) {
        parts.push(await analyzeJob(join(JOBS_DIR, jobId), meta))
      }
      rows.push(combineTakes(parts, meta, `${parts.length} 章长段`))
    } else {
      rows.push(await analyzeJob(join(JOBS_DIR, entry.jobIds[0]), meta))
    }
  }
  for (const item of HISTORY) {
    try {
      console.log(`[analyze] ${item.key} (history ${item.jobId})`)
      rows.push(await analyzeJob(join(HISTORY_JOBS_DIR, item.jobId), historyMeta(item)))
    } catch (cause) {
      console.warn(`[skip history] ${item.key}: ${cause instanceof Error ? cause.message : String(cause)}`)
    }
  }
  return { rows, failed }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  if (args.includes('--dry-run')) { await dryRun(); return }
  const analyzeOnly = args.includes('--analyze-only')
  const force = args.includes('--force')
  const started = Date.now()
  await mkdir(ROUND_DIR, { recursive: true })
  await runSpecs(SPECS, { force, analyzeOnly })
  const { rows, failed } = await collectRows()
  await writeFile(join(ROUND_DIR, 'metrics.json'), JSON.stringify(rows, null, 2))
  const report = renderReport(rows, failed, stamp())
  await writeFile(join(ROUND_DIR, 'report.md'), report)
  console.log(`\n[done] ${rows.length} rows, ${failed.length} unfinished, ${((Date.now() - started) / 1000).toFixed(0)}s`)
  console.log(`report: ${join(ROUND_DIR, 'report.md')}`)
}

main().catch((cause) => {
  console.error(cause)
  process.exit(1)
})

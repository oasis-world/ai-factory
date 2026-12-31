/** ffmpeg-based audio probes for long-form narration evaluation. */

import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)
const MAX_BUFFER = 32 * 1024 * 1024

export interface SilenceInterval { start: number; end: number; duration: number }
export interface SpeechBounds { duration: number; leading: number; trailing: number; speech: number }
export interface Loudness { lufs: number | null; peak: number | null }

export async function probeDuration(file: string): Promise<number> {
  const { stdout } = await run('ffprobe', [
    '-v', 'error', '-show_entries', 'format=duration',
    '-of', 'default=nw=1:nk=1', file,
  ])
  const value = Number(stdout.trim())
  return Number.isFinite(value) ? value : 0
}

/** Detect silences with ffmpeg silencedetect and pair start/end lines in order. */
export async function detectSilences(
  file: string, noiseDb = -40, minDuration = 0.05,
): Promise<{ duration: number; intervals: SilenceInterval[] }> {
  const [duration, { stderr }] = await Promise.all([
    probeDuration(file),
    run('ffmpeg', [
      '-hide_banner', '-nostats', '-i', file,
      '-af', `silencedetect=noise=${noiseDb}dB:d=${minDuration}`,
      '-f', 'null', '-',
    ], { maxBuffer: MAX_BUFFER }),
  ])
  const intervals: SilenceInterval[] = []
  let open: number | null = null
  for (const line of stderr.split('\n')) {
    const start = /silence_start: (-?[\d.]+)/.exec(line)
    if (start) { open = Math.max(0, Number(start[1])); continue }
    const end = /silence_end: (-?[\d.]+) \| silence_duration: (-?[\d.]+)/.exec(line)
    if (!end) continue
    const edge = Math.max(0, Number(end[1]))
    const begin = open ?? Math.max(0, edge - Number(end[2]))
    intervals.push({ start: begin, end: edge, duration: Math.max(0, edge - begin) })
    open = null
  }
  if (open !== null && open < duration) {
    intervals.push({ start: open, end: duration, duration: duration - open })
  }
  return { duration, intervals }
}

/** Leading / trailing silence trimmed at -40 dB, plus the spoken duration. */
export async function speechBounds(file: string): Promise<SpeechBounds> {
  const { duration, intervals } = await detectSilences(file, -40, 0.05)
  const first = intervals[0]
  const last = intervals[intervals.length - 1]
  const leading = first && first.start <= 0.04 ? Math.min(first.end, duration) : 0
  const trailing = last && last.end >= duration - 0.06
    ? Math.min(duration - last.start, duration - leading) : 0
  return { duration, leading, trailing, speech: Math.max(0.1, duration - leading - trailing) }
}

/** Integrated loudness (LUFS) and true peak (dBFS) of one media file. */
export async function loudness(file: string): Promise<Loudness> {
  const { stderr } = await run('ffmpeg', [
    '-hide_banner', '-nostats', '-i', file,
    '-filter_complex', 'ebur128=framelog=quiet:peak=true', '-f', 'null', '-',
  ], { maxBuffer: MAX_BUFFER })
  const lufs = [...stderr.matchAll(/I:\s*(-?[\d.]+)\s*LUFS/g)].at(-1)
  const peak = [...stderr.matchAll(/Peak:\s*(-?[\d.]+)\s*dBFS/g)].at(-1)
  return {
    lufs: lufs ? Number(lufs[1]) : null,
    peak: peak ? Number(peak[1]) : null,
  }
}

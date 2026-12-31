import { execFile } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type { FfmpegTools, MasterClip, MasterOptions, MasterResult } from '../services/audio-studio/types.ts'
import { MAX_TEMPO, MIN_TEMPO } from '../services/audio-studio/quality.ts'

const run = promisify(execFile)
const RATE = 48000
const MAX_BUFFER = 16 * 1024 * 1024
const FADE_SEC = 0.015
/** Every segment is aligned to this integrated loudness before concatenation. */
const SEGMENT_LUFS = -20
/** Final master target for mobile / podcast narration. */
const MASTER_LUFS = -16
const TRUE_PEAK_MAX = -1.5
/** Head + tail silence kept by trimSegment (0.05 s in, 0.08 s out). */
const TRIM_PAD_SEC = 0.13

async function probeDuration(file: string): Promise<number> {
  const { stdout } = await run('ffprobe', [
    '-v', 'error', '-show_entries', 'format=duration',
    '-of', 'default=noprint_wrappers=1:nokey=1', file,
  ])
  const value = Number(stdout.trim())
  return Number.isFinite(value) ? value : 0
}

interface Loudness { lufs: number | null; peak: number | null }

async function measureLoudness(file: string): Promise<Loudness> {
  const { stderr } = await run('ffmpeg', [
    '-hide_banner', '-nostats', '-i', file,
    '-filter_complex', 'ebur128=framelog=quiet:peak=true', '-f', 'null', '-',
  ], { maxBuffer: MAX_BUFFER })
  const lufs = [...stderr.matchAll(/I:\s*(-?[\d.]+)\s*LUFS/g)].at(-1)
  const peak = [...stderr.matchAll(/Peak:\s*(-?[\d.]+)\s*dBFS/g)].at(-1)
  return { lufs: lufs ? Number(lufs[1]) : null, peak: peak ? Number(peak[1]) : null }
}

/** Leading / trailing silence removed at -40 dB -> spoken duration in seconds. */
async function speechDuration(file: string): Promise<number> {
  const [duration, { stderr }] = await Promise.all([
    probeDuration(file),
    run('ffmpeg', [
      '-hide_banner', '-nostats', '-i', file,
      // Same high-pass as trimSegment so low-frequency rumble does not mask silence.
      '-af', 'highpass=f=70,silencedetect=noise=-40dB:d=0.05', '-f', 'null', '-',
    ], { maxBuffer: MAX_BUFFER }),
  ])
  let firstStart = -1
  let firstEnd = -1
  let lastStart = -1
  let lastEnd = -1
  for (const line of stderr.split('\n')) {
    const start = /silence_start: (-?[\d.]+)/.exec(line)
    if (start) {
      const at = Math.max(0, Number(start[1]))
      if (firstStart < 0) firstStart = at
      lastStart = at
      continue
    }
    const end = /silence_end: (-?[\d.]+)/.exec(line)
    if (end) {
      lastEnd = Number(end[1])
      if (firstEnd < 0) firstEnd = lastEnd
    }
  }
  const leading = firstStart >= 0 && firstStart <= 0.04 && firstEnd >= 0
    ? Math.min(firstEnd, duration) : 0
  const trailing = lastStart >= 0 && lastStart > 0.04 && (lastEnd < 0 || lastEnd >= duration - 0.06)
    ? Math.min(duration - lastStart, duration - leading) : 0
  return Math.max(0.1, duration - leading - trailing)
}

function clamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value))
}

/** Trim leading + trailing silence on both sides at -40 dB, keeping a short pad. */
async function trimSegment(input: string, output: string): Promise<number> {
  const trim = 'silenceremove=start_periods=1:start_duration=0.02:start_threshold=-40dB'
  await run('ffmpeg', [
    '-y', '-hide_banner', '-loglevel', 'error', '-i', input,
    '-af', `aresample=${RATE},aformat=sample_fmts=fltp:channel_layouts=mono,highpass=f=70`
      + `,${trim}:start_silence=0.05,areverse,${trim}:start_silence=0.08,areverse`,
    '-c:a', 'pcm_s16le', output,
  ])
  return probeDuration(output)
}

function outputArgs(output: string): string[] {
  const ext = output.split('.').pop()?.toLowerCase()
  // Speech-optimised Ogg Opus: clear narration at ~0.36 MB/min (vs ~1.4 MB/min MP3 192k).
  if (ext === 'opus' || ext === 'ogg') {
    return ['-c:a', 'libopus', '-b:a', '48k', '-application', 'voip', '-vbr', 'on', '-frame_duration', '20']
  }
  if (ext === 'mp3') return ['-c:a', 'libmp3lame', '-b:a', '192k']
  if (ext === 'm4a') return ['-c:a', 'aac', '-b:a', '192k']
  return ['-c:a', 'pcm_s16le']
}

interface PreparedClip { file: string; dur: number; gain: number; gap: number; tempo: number }

async function prepareClip(clip: MasterClip, work: string, index: number, options: MasterOptions): Promise<PreparedClip> {
  const file = join(work, `trim-${String(index).padStart(3, '0')}.wav`)
  const dur = await trimSegment(clip.file, file)
  const { lufs } = await measureLoudness(file)
  const gain = lufs === null ? 0 : clamp(SEGMENT_LUFS - lufs, -10, 8)
  let tempo = clamp(options.speed ?? 1, 0.5, 2)
  if (options.targetPace && options.targetPace > 0 && clip.spokenChars > 0) {
    const speechDur = Math.max(0.1, dur - TRIM_PAD_SEC)
    const rawPace = clip.spokenChars / speechDur
    tempo = clamp(options.targetPace / rawPace, MIN_TEMPO, MAX_TEMPO)
  }
  return { file, dur, gain, gap: Math.max(0, clip.gapBeforeSec), tempo }
}

export const ffmpegTools: FfmpegTools = {
  probeDuration,
  speechDuration,

  async master(clips: MasterClip[], output: string, options: MasterOptions): Promise<MasterResult> {
    if (!clips.length) throw new Error('没有可拼接的分段音频。')
    const work = await mkdtemp(join(tmpdir(), 'audio-studio-'))
    try {
      const prepared: PreparedClip[] = []
      for (let i = 0; i < clips.length; i += 1) {
        prepared.push(await prepareClip(clips[i], work, i, options))
      }
      const filters: string[] = []
      const labels: string[] = []
      for (let i = 0; i < prepared.length; i += 1) {
        const { dur, gain, tempo } = prepared[i]
        const fadeOutAt = Math.max(0, dur - FADE_SEC)
        // Fades run before atempo so the fade length stays tied to the trimmed source.
        filters.push(`[${i}:a]volume=${gain.toFixed(2)}dB,afade=t=in:st=0:d=${FADE_SEC}`
          + `,afade=t=out:st=${fadeOutAt.toFixed(3)}:d=${FADE_SEC},atempo=${tempo.toFixed(3)}[a${i}]`)
        labels.push(`[a${i}]`)
      }
      // One finite anullsrc per gap: reusing a single label across concat inputs
      // makes ffmpeg's implicit asplit misalign and repeat the first clip.
      for (let i = 1; i < prepared.length; i += 1) {
        if (prepared[i].gap > 0.01) {
          filters.push(`anullsrc=r=${RATE}:cl=mono:d=${prepared[i].gap.toFixed(3)}[gap${i}]`)
        }
      }
      const parts: string[] = []
      for (let i = 0; i < labels.length; i += 1) {
        if (i > 0 && prepared[i].gap > 0.01) parts.push(`[gap${i}]`)
        parts.push(labels[i])
      }
      filters.push(`${parts.join('')}concat=n=${parts.length}:v=0:a=1[joined]`)
      const joined = join(work, 'joined.wav')
      await run('ffmpeg', [
        '-y', '-hide_banner', '-loglevel', 'error',
        ...prepared.flatMap((clip) => ['-i', clip.file]),
        '-filter_complex', filters.join(';'), '-map', '[joined]', '-c:a', 'pcm_s16le', joined,
      ])
      // Reach -16 LUFS: static gain when peaks allow, otherwise a look-ahead
      // limiter shaves only the peaks so speech dynamics stay intact.
      const { lufs, peak } = await measureLoudness(joined)
      const targetGain = clamp(lufs === null ? 0 : MASTER_LUFS - lufs, -12, 12)
      const peakGain = peak === null ? targetGain : TRUE_PEAK_MAX - peak
      const gainDb = Math.max(targetGain, 0)
      const af = targetGain <= peakGain
        ? `volume=${targetGain.toFixed(2)}dB`
        // Sample-peak limiter with extra headroom for inter-sample / Opus overshoot.
        : `volume=${gainDb.toFixed(2)}dB,alimiter=limit=${(TRUE_PEAK_MAX - 1.2).toFixed(1)}dB:level=false`
      await run('ffmpeg', [
        '-y', '-hide_banner', '-loglevel', 'error', '-i', joined,
        '-af', af, ...outputArgs(output), output,
      ])
      return {
        durationSec: await probeDuration(output),
        appliedTempos: prepared.map((clip) => Number(clip.tempo.toFixed(3))),
      }
    } finally {
      await rm(work, { recursive: true, force: true })
    }
  },
}

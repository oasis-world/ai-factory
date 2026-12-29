import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import type { FfmpegTools } from '../services/audio-studio/types.ts'

const run = promisify(execFile)
const RATE = 48000
const GAP_SEC = 0.08

async function probeDuration(file: string): Promise<number> {
  const { stdout } = await run('ffprobe', [
    '-v', 'error', '-show_entries', 'format=duration',
    '-of', 'default=noprint_wrappers=1:nokey=1', file,
  ])
  const n = Number(stdout.trim())
  return Number.isFinite(n) ? n : 0
}

async function peakDb(file: string): Promise<number> {
  try {
    const { stderr } = await run('ffmpeg', [
      '-hide_banner', '-nostats', '-i', file, '-af', 'volumedetect', '-f', 'null', '-',
    ], { maxBuffer: 4 * 1024 * 1024 })
    const match = /max_volume:\s*(-?[\d.]+)\s*dB/.exec(stderr)
    return match ? Number(match[1]) : -3
  } catch {
    return -3
  }
}

function outputArgs(output: string): string[] {
  const ext = output.split('.').pop()?.toLowerCase()
  if (ext === 'mp3') return ['-c:a', 'libmp3lame', '-b:a', '192k']
  if (ext === 'm4a') return ['-c:a', 'aac', '-b:a', '192k']
  return ['-c:a', 'pcm_s16le']
}

export const ffmpegTools: FfmpegTools = {
  probeDuration,

  async master(inputs, output, speed): Promise<void> {
    if (!inputs.length) throw new Error('没有可拼接的分段音频。')
    // Edge trim + fades, joined with a short breath gap. Peak normalization in
    // pass 2 preserves natural TTS dynamics (no dynamic loudnorm compression).
    const filters: string[] = []
    const labels: string[] = []
    for (let i = 0; i < inputs.length; i += 1) {
      const dur = await probeDuration(inputs[i])
      const outEnd = Math.max(0, dur - 0.01)
      filters.push(`[${i}:a]aresample=${RATE},aformat=sample_fmts=fltp:channel_layouts=mono,highpass=f=70,silenceremove=start_periods=1:start_duration=0.02:start_threshold=-45dB,afade=t=in:st=0:d=0.01,afade=t=out:st=${outEnd.toFixed(3)}:d=0.01[a${i}]`)
      labels.push(`[a${i}]`)
    }
    // One finite anullsrc per gap: reusing a single [gap] label across concat
    // inputs makes ffmpeg's implicit asplit misalign and repeat the first clip.
    for (let i = 1; i < labels.length; i += 1) {
      filters.push(`anullsrc=r=${RATE}:cl=mono:d=${GAP_SEC}[gap${i}]`)
    }
    const concatParts: string[] = []
    for (let i = 0; i < labels.length; i += 1) {
      if (i > 0) concatParts.push(`[gap${i}]`)
      concatParts.push(labels[i])
    }
    filters.push(`${concatParts.join('')}concat=n=${concatParts.length}:v=0:a=1[joined]`)
    const raw = output.replace(/\.[^.]+$/, '') + '.master.wav'
    await run('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error',
      ...inputs.flatMap((f) => ['-i', f]),
      '-filter_complex', filters.join(';'), '-map', '[joined]', '-c:a', 'pcm_s16le', raw])
    const gain = Math.min(6, Math.max(-12, -1 - await peakDb(raw)))
    const tempo = speed && Math.abs(speed - 1) > 0.01 ? `,atempo=${Math.min(2, Math.max(0.5, speed))}` : ''
    await run('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', raw,
      '-af', `volume=${gain.toFixed(2)}dB${tempo}`, ...outputArgs(output), output])
  },
}

import { useEffect, useState } from 'react'
import '../styles/comic-progress.css'

interface Props {
  label: string
  estimateMs: number
  onStop?: () => void
}

/** Optimistic progress bar: eases toward 92%, completes when the real call ends. */
export function GenerationProgress({ label, estimateMs, onStop }: Props) {
  const [progress, setProgress] = useState(6)

  useEffect(() => {
    const started = Date.now()
    const tau = Math.max(3000, estimateMs / 2.5)
    const timer = window.setInterval(() => {
      const elapsed = Date.now() - started
      const next = 6 + 86 * (1 - Math.exp(-elapsed / tau))
      setProgress(Math.min(92, next))
    }, 150)
    return () => window.clearInterval(timer)
  }, [estimateMs])

  const seconds = Math.max(1, Math.round(estimateMs / 1000))

  return (
    <div className="gen-progress" role="status" aria-live="polite">
      <div className="gen-progress-head">
        <strong>{label}</strong>
        <span>预计约 {seconds}s · 基于历史调用</span>
        {onStop && (
          <button type="button" className="btn small ghost" onClick={onStop}>停止生成</button>
        )}
      </div>
      <div className="gen-progress-track">
        <div className="gen-progress-fill" style={{ width: `${progress}%` }} />
      </div>
      <p className="gen-progress-hint">实际耗时可能不同，完成后会自动显示结果。</p>
    </div>
  )
}

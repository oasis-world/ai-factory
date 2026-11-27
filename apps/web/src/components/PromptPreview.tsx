import { useState } from 'react'
import type { ExpandedPrompt } from '@prompt-types'
import type { StudioStatus } from '../lib/usePromptStudio'

interface Props {
  status: StudioStatus
  result: ExpandedPrompt | null
  error: string
  onUpdateField: (field: keyof ExpandedPrompt, value: string) => void
  onUpdateDetails: (value: string) => void
  onRecompose: () => void
}

function EditableField({ label, value, rows = 2, onChange }: {
  label: string
  value: string
  rows?: number
  onChange: (value: string) => void
}) {
  return (
    <label className="preview-field">
      <span>{label}</span>
      <textarea rows={rows} value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  )
}

export function PromptPreview({
  status, result, error, onUpdateField, onUpdateDetails, onRecompose,
}: Props) {
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    if (!result) return
    try {
      await navigator.clipboard.writeText(result.englishPrompt)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  if (status === 'loading' && !result) {
    return (
      <section className="panel studio-preview">
        <div className="preview-empty">
          <span className="spinner" />
          <strong>本地模型正在扩展 Prompt…</strong>
          <span>首次推理可能需要几十秒，取决于你的机器和模型大小。</span>
        </div>
      </section>
    )
  }

  if (!result) {
    return (
      <section className="panel studio-preview">
        <div className="preview-empty">
          <h2>英文 Prompt 预览</h2>
          <p>在左边输入中文创意并点击生成，结构化结果与最终英文 Prompt 会显示在这里。</p>
          {error && <p className="studio-error">{error}</p>}
        </div>
      </section>
    )
  }

  return (
    <section className="panel studio-preview">
      <div className="preview-head">
        <div>
          <h2 className="panel-title">结构化结果</h2>
          <p className="panel-hint">可直接编辑；改完后点击「重新组合」更新英文 Prompt。</p>
        </div>
        <span className="pill status-done">{result.model}</span>
      </div>

      <div className="preview-fields">
        <EditableField label="主体 subject" value={result.subject} onChange={(value) => onUpdateField('subject', value)} />
        <EditableField label="构图 composition" value={result.composition} onChange={(value) => onUpdateField('composition', value)} />
        <EditableField label="风格 style" value={result.style} onChange={(value) => onUpdateField('style', value)} />
        <EditableField label="光线 lighting" value={result.lighting} onChange={(value) => onUpdateField('lighting', value)} />
        <EditableField label="色彩 color palette" value={result.colorPalette} onChange={(value) => onUpdateField('colorPalette', value)} />
        <EditableField
          label="细节 details（每行一条）"
          value={result.details.join('\n')}
          rows={4}
          onChange={onUpdateDetails}
        />
        <EditableField label="负面提示词 negative" value={result.negativePrompt} onChange={(value) => onUpdateField('negativePrompt', value)} />
      </div>

      <div className="prompt-output">
        <div className="prompt-output-head">
          <h3>最终英文 Prompt</h3>
          <div className="prompt-actions">
            <button type="button" className="btn small ghost" onClick={onRecompose}>重新组合</button>
            <button type="button" className="btn small" onClick={copy}>{copied ? '已复制 ✓' : '复制'}</button>
          </div>
        </div>
        <textarea readOnly value={result.englishPrompt} rows={5} aria-label="最终英文 Prompt" />
        <p className="prompt-meta">Provider: {result.provider} · Model: {result.model}</p>
      </div>
      {error && <p className="studio-error">{error}</p>}
    </section>
  )
}

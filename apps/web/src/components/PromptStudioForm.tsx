import { useRef, useState } from 'react'
import type { FormEvent, MouseEvent } from 'react'
import { ASPECT_RATIOS, STYLE_PRESETS } from '@prompt-engine'
import type { ArtisticStyle, DetailLevel, PromptRequest } from '@prompt-types'
import type { StudioStatus } from '../lib/usePromptStudio'

const EXAMPLES = [
  '一位穿汉服的少女站在赛博朋克城市的雨夜街头',
  '一只橘猫在太空站窗边眺望地球',
  '未来城市天际线的电影海报，日落时分',
]

interface Props {
  models: string[]
  model: string
  status: StudioStatus
  error: string
  onModelChange: (model: string) => void
  onRefreshModels: () => void
  onGenerate: (request: PromptRequest) => void
}

export function PromptStudioForm({
  models, model, status, error, onModelChange, onRefreshModels, onGenerate,
}: Props) {
  const [idea, setIdea] = useState('')
  const [style, setStyle] = useState<ArtisticStyle>('cinematic')
  const [aspectRatio, setAspectRatio] = useState('16:9')
  const [detailLevel, setDetailLevel] = useState<DetailLevel>('detailed')
  const [negativePrompt, setNegativePrompt] = useState('')
  const ideaRef = useRef<HTMLTextAreaElement>(null)

  const clearIdea = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
    setIdea('')
    ideaRef.current?.focus()
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!idea.trim() || !model || status === 'loading') return
    onGenerate({ idea: idea.trim(), style, aspectRatio, detailLevel, negativePrompt })
  }

  return (
    <form className="panel studio-form" onSubmit={submit}>
      <div className="studio-form-head">
        <div>
          <h2 className="panel-title">创作输入</h2>
          <p className="panel-hint">中文描述你的创意，Engine 会把它扩展成结构化英文 Prompt。</p>
        </div>
      </div>

      <label className="field-label">创意描述</label>
      <div className="textarea-wrap">
        <textarea
          ref={ideaRef}
          value={idea}
          onChange={(event) => setIdea(event.target.value)}
          placeholder="例如：一位穿汉服的少女站在赛博朋克城市的雨夜街头…"
          rows={4}
        />
        {idea && (
          <button type="button" className="clear-btn studio-clear" aria-label="清空创意"
            onMouseDown={(event) => event.preventDefault()} onClick={clearIdea}>
            ×
          </button>
        )}
      </div>
      <div className="studio-examples">
        {EXAMPLES.map((example) => (
          <button type="button" key={example} className="chip" onClick={() => setIdea(example)}>
            {example}
          </button>
        ))}
      </div>

      <label className="field-label">艺术风格</label>
      <div className="style-grid">
        {STYLE_PRESETS.map((preset) => (
          <button
            type="button"
            key={preset.id}
            className={`style-chip${style === preset.id ? ' selected' : ''}`}
            onClick={() => setStyle(preset.id)}
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className="studio-row">
        <label className="field-label">画幅
          <select value={aspectRatio} onChange={(event) => setAspectRatio(event.target.value)}>
            {ASPECT_RATIOS.map((ratio) => <option key={ratio} value={ratio}>{ratio}</option>)}
          </select>
        </label>
        <label className="field-label">细节量
          <select value={detailLevel} onChange={(event) => setDetailLevel(event.target.value as DetailLevel)}>
            <option value="standard">标准</option>
            <option value="detailed">丰富</option>
          </select>
        </label>
      </div>

      <label className="field-label">负面提示词（可选）
        <input
          value={negativePrompt}
          onChange={(event) => setNegativePrompt(event.target.value)}
          placeholder="例如：低质量、水印、多余的手指"
        />
      </label>

      <div className="studio-model-row">
        <label className="field-label">本地模型
          <select value={model} onChange={(event) => onModelChange(event.target.value)}>
            {models.length === 0
              ? <option value="">未检测到模型</option>
              : models.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
        <button type="button" className="btn small ghost" onClick={onRefreshModels}>刷新模型</button>
      </div>

      {error && <p className="studio-error">{error}</p>}
      <button type="submit" className="btn studio-submit" disabled={!idea.trim() || !model || status === 'loading'}>
        {status === 'loading' ? '生成中…（本地模型推理中）' : '生成英文 Prompt'}
      </button>
    </form>
  )
}

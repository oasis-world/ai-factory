import { useState } from 'react'
import { imageUrl } from '../lib/comfyClient'
import type { ComicProject } from '../lib/comicStore'
import type { ComicVideo as ComicVideoRecord } from '../lib/comicVideoTypes'
import type { ComicVoiceover } from '../lib/comicVoiceTypes'
import { VOICE_PRESETS } from '../lib/comicVoiceTypes'
import { defaultVoiceText } from '../lib/comicVoiceovers'
import type { RenderProgress as ProgressState } from '../lib/useComicS4'
import type { ComfyTtsWorkflows } from '../lib/useComfyTtsWorkflows'
import type { VoiceRenderOptions } from '../lib/useComicVoice'
import { Icon } from './Icon'
import { ComicVoiceControls } from './ComicVoiceControls'
import { RenderProgress } from './RenderProgress'
import '../styles/comic-render.css'
import '../styles/comic-voice.css'

interface Props {
  project: ComicProject
  /** Latest card-07 voiceover for this page, when one exists. */
  voiceover: ComicVoiceover | undefined
  /** Latest card-06 video; the mux target. */
  video: ComicVideoRecord | undefined
  workflows: ComfyTtsWorkflows
  busy: boolean
  error: string
  progress: ProgressState | null
  rendering: boolean
  busyKind: 'voice' | 'mux' | null
  operationLabel: string
  onStop: () => void
  onRender: (options: VoiceRenderOptions) => void
  onMux: () => void
}

/** 07 card body: TTS workflow + voice + narration text, audio preview, mux. */
export function ComicVoice({
  project, voiceover, video, workflows, busy, error, progress, rendering,
  busyKind, operationLabel, onStop, onRender, onMux,
}: Props) {
  const page = project.pages.find((item) => item.status === 'approved')
  const [text, setText] = useState(() => (page ? defaultVoiceText(project, page) : ''))
  const [voiceId, setVoiceId] = useState(VOICE_PRESETS[2].id)
  const [referenceFile, setReferenceFile] = useState<File | null>(null)
  const [speaker, setSpeaker] = useState('')
  const [description, setDescription] = useState('')
  const [instruct, setInstruct] = useState('')
  const online = !!workflows.status
  const folders = new Map<string, typeof workflows.workflows>()
  workflows.workflows.forEach((item) => {
    const list = folders.get(item.folder) ?? []
    list.push(item)
    folders.set(item.folder, list)
  })
  const merged = !!(video && voiceover && video.voiceoverId === voiceover.id)
  const audioRef = voiceover?.audios[0]
  const canRender = busy || rendering || !online || !workflows.selectedPath || !text.trim()
  const canMux = busy || rendering || !online || !voiceover || !video

  return (
    <div className="comic-voice-body">
      <div className="render-status">
        <span className={`render-dot${online ? ' online' : ''}`} />
        <strong>{online ? 'ComfyUI 已连接' : 'ComfyUI 未连接'}</strong>
        <button
          type="button"
          className={`btn small ghost render-refresh-btn${workflows.loading ? ' is-loading' : ''}`}
          disabled={workflows.loading}
          aria-label="刷新连接"
          title="刷新连接"
          onClick={() => void workflows.refresh()}
        >
          <Icon name="refresh" size={12} />
        </button>
      </div>
      {workflows.error && <p className="comic-error-inline">{workflows.error}</p>}

      <label className="field-label voice-workflow-select">
        文字转语音工作流
        <select
          aria-label="文字转语音工作流"
          value={workflows.selectedPath}
          disabled={workflows.loading}
          onChange={(event) => workflows.selectWorkflow(event.target.value)}
        >
          <option value="">请选择文字转语音工作流</option>
          {[...folders].map(([folder, items]) => (
            <optgroup key={folder} label={folder}>
              {items.map((item) => (
                <option key={item.path} value={item.path}>{item.name}</option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      {!workflows.loading && online && !workflows.workflows.length && (
        <p className="comic-error-inline">
          未找到文字转语音工作流。推荐安装 ComfyUI-QwenTTS（Qwen3-TTS，9 个内置真人音色）或
          ComfyUI-VoxCPM2（描述造声音），也可用 IndexTTS / F5-TTS / TTS Audio Suite；
          在 ComfyUI 里保存一个带文本输入与 SaveAudio 节点的工作流，再点刷新。
        </p>
      )}

      <ComicVoiceControls
        rendering={rendering}
        voiceId={voiceId}
        onVoiceId={setVoiceId}
        referenceFile={referenceFile}
        onReferenceFile={setReferenceFile}
        speaker={speaker}
        onSpeaker={setSpeaker}
        description={description}
        onDescription={setDescription}
        instruct={instruct}
        onInstruct={setInstruct}
      />

      <label className="field-label voice-text-field">
        配音文字
        <textarea
          rows={4}
          value={text}
          disabled={rendering}
          placeholder="输入要朗读的文字…"
          onChange={(event) => setText(event.target.value)}
        />
      </label>

      <div className="render-actions voice-actions">
        <button
          type="button" className="btn small" disabled={canRender}
          onClick={() => onRender({
            text, voiceId, referenceFile, speaker, voiceDescription: description, instruct,
          })}
        >
          {busyKind === 'voice' ? '配音生成中…' : voiceover ? '重新生成配音' : '生成配音'}
        </button>
        <button
          type="button" className="btn small" disabled={canMux}
          onClick={onMux}
        >
          {busyKind === 'mux' ? '合并中…' : merged ? '重新合并到视频' : '合并到第 06 卡视频'}
        </button>
      </div>
      {error && !rendering && <p className="comic-error-inline">{error}</p>}
      <p className="voice-hint">
        合并会用配音替换原视频音轨；视频比配音短时自动循环画面铺满配音时长，
        合并结果会出现在第 06 卡。
      </p>

      {rendering && progress && (
        <RenderProgress label={operationLabel} progress={progress} onStop={onStop} />
      )}

      {voiceover && audioRef ? (
        <figure className="voice-result">
          <audio controls preload="metadata" src={imageUrl(audioRef)} />
          <figcaption>
            {voiceover.voiceLabel} · {voiceover.workflowName}
            {merged ? ' · 已合并到第 06 卡视频' : ''}
          </figcaption>
        </figure>
      ) : (
        <div className="detail-empty render-empty">
          <span>输入文字生成配音后，再合并进第 06 卡的视频。</span>
        </div>
      )}
    </div>
  )
}

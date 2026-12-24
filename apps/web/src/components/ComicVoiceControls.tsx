import { QWEN_SPEAKERS, VOICE_DESCRIPTIONS, VOICE_PRESETS } from '../lib/comicVoiceTypes'
import { LocalImageUploadButton } from './LocalImageUploadButton'

interface Props {
  rendering: boolean
  /** Reference-file preset (clone workflows). */
  voiceId: string
  onVoiceId: (value: string) => void
  referenceFile: File | null
  onReferenceFile: (file: File | null) => void
  /** Qwen3-TTS preset speaker name; '' = workflow default. */
  speaker: string
  onSpeaker: (value: string) => void
  /** Voice-design description text ('' = none). */
  description: string
  onDescription: (value: string) => void
  instruct: string
  onInstruct: (value: string) => void
}

/** 07 card voice choices: reference clip, Qwen preset speaker, voice design. */
export function ComicVoiceControls({
  rendering, voiceId, onVoiceId, referenceFile, onReferenceFile,
  speaker, onSpeaker, description, onDescription, instruct, onInstruct,
}: Props) {
  const descriptionPreset = VOICE_DESCRIPTIONS.find((item) => item.description === description)?.id ?? ''

  return (
    <>
      <div className="voice-row">
        <label className="field-label voice-preset-select">
          声音（参考音频）
          <select
            aria-label="声音（参考音频）"
            value={voiceId}
            disabled={rendering || !!referenceFile}
            onChange={(event) => onVoiceId(event.target.value)}
          >
            {VOICE_PRESETS.map((item) => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </select>
        </label>
        <LocalImageUploadButton
          label={referenceFile ? `已选：${referenceFile.name}` : '上传参考音频（自定义声音）'}
          ghost
          disabled={rendering}
          accept="audio/*,.wav,.mp3,.flac,.ogg,.m4a"
          onFile={(file) => onReferenceFile(file)}
        />
        {referenceFile && (
          <button
            type="button" className="btn small ghost" disabled={rendering}
            onClick={() => onReferenceFile(null)}
          >
            用预设声音
          </button>
        )}
      </div>

      <label className="field-label voice-wide-field">
        预设音色（Qwen3-TTS MLX CustomVoice，9 个内置真人音色）
        <select
          aria-label="预设音色"
          value={speaker}
          disabled={rendering}
          onChange={(event) => onSpeaker(event.target.value)}
        >
          <option value="">不指定（用工作流里的音色）</option>
          {QWEN_SPEAKERS.map((item) => (
            <option key={item.id} value={item.id}>{item.label}</option>
          ))}
        </select>
      </label>

      <label className="field-label voice-wide-field">
        描述造声音（Qwen3-TTS MLX VoiceDesign / VoxCPM2 MLX）
        <select
          aria-label="描述造声音预设"
          value={descriptionPreset}
          disabled={rendering}
          onChange={(event) => {
            const preset = VOICE_DESCRIPTIONS.find((item) => item.id === event.target.value)
            onDescription(preset?.description ?? '')
          }}
        >
          <option value="">不用描述（自定义写在下面）</option>
          {VOICE_DESCRIPTIONS.map((item) => (
            <option key={item.id} value={item.id}>{item.label}</option>
          ))}
        </select>
      </label>
      <input
        type="text"
        className="voice-text-input"
        aria-label="音色描述"
        value={description}
        disabled={rendering}
        placeholder="音色描述，如：温柔甜美的年轻女声（留空则不用）"
        onChange={(event) => onDescription(event.target.value)}
      />
      <input
        type="text"
        className="voice-text-input"
        aria-label="风格指令"
        value={instruct}
        disabled={rendering}
        placeholder="风格指令（可选，如：用愤怒的语气说，仅 Qwen CustomVoice 生效）"
        onChange={(event) => onInstruct(event.target.value)}
      />
      <p className="voice-hint">
        预设音色/描述/风格只在工作流有对应输入时生效：Qwen3-TTS 用 voice 与 instruct，
        VoiceDesign 与 VoxCPM2 用描述输入；IndexTTS 等克隆类工作流走上面的参考音频。
      </p>
    </>
  )
}

import {
  CARAMEL_TONES, ENGINE_LABELS,
  engineSupportsLanguage, engineVoicesFor, type StudioEngine,
} from '../lib/voiceStudioEngines'
import type { VoiceLanguage } from '../lib/voiceLanguages'
import { ClearableInput } from './VoiceTextInputs'

interface Props {
  engine: StudioEngine
  language: VoiceLanguage
  speaker: string
  onSpeaker: (value: string) => void
  instruction: string
  onInstruction: (value: string) => void
  disabled: boolean
}

/** Preset controls for the three newly added local engines. */
export function EnginePresetFields({
  engine, language, speaker, onSpeaker, instruction, onInstruction, disabled,
}: Props) {
  const supported = engineSupportsLanguage(engine, language)
  const voices = supported ? engineVoicesFor(engine, language) : []
  const title = `${ENGINE_LABELS[engine]} · ${engine === 'caramel2' ? '英语拟真人声' : '内置音色'}`

  return (
    <>
      <div className="vs-field">
        <div className="vs-field-head">
          <span className="vs-label">选择音色</span>
          <span className="vs-count">{title}</span>
        </div>
        {!supported ? (
          <p className="vs-notice">
            {ENGINE_LABELS[engine]}目前只支持
            {engine === 'caramel2' ? '美式 / 英式英语' : '普通话、美式/英式英语与日语'}
            ，请在上方切换到对应语种。
          </p>
        ) : voices.length ? (
          <div className="vs-speakers" role="radiogroup" aria-label="预设音色">
            {voices.map((item) => (
              <button
                type="button"
                key={item.id}
                role="radio"
                aria-checked={speaker === item.id}
                className={`vs-speaker${speaker === item.id ? ' is-active' : ''}`}
                disabled={disabled}
                onClick={() => onSpeaker(item.id)}
              >
                <strong>{item.label}</strong>
                <span>{item.detail}</span>
              </button>
            ))}
          </div>
        ) : (
          <p className="vs-notice">
            {ENGINE_LABELS[engine]}暂不支持这个语种，请切换语种或换一个生成引擎。
          </p>
        )}
      </div>

      {engine === 'caramel2' && (
        <div className="vs-field">
          <div className="vs-field-head">
            <span className="vs-label">语气</span>
            <span className="vs-count">自然停顿、犹豫与笑声会自动生成</span>
          </div>
          <div className="vs-chips">
            {CARAMEL_TONES.map((tone) => (
              <button
                type="button"
                key={tone.id}
                className={`vs-chip${(instruction || 'normal') === tone.id ? ' is-active' : ''}`}
                disabled={disabled}
                onClick={() => onInstruction(tone.id)}
              >
                {tone.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {engine === 'ming3' && (
        <div className="vs-field">
          <div className="vs-field-head">
            <span className="vs-label">风格描述<span className="vs-optional">可选</span></span>
            <span className="vs-count">填写后替代上方音色</span>
          </div>
          <ClearableInput
            ariaLabel="风格描述"
            value={instruction}
            onChange={onInstruction}
            disabled={disabled}
            placeholder="例如：成熟沉稳的纪录片旁白，语速舒缓"
          />
        </div>
      )}

    </>
  )
}

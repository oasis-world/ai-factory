import type { StudioReference } from '../lib/voiceStudio'
import type { StudioEngine } from '../lib/voiceStudioEngines'
import { ClearableInput } from './VoiceTextInputs'
import { VoiceReferenceInput } from './VoiceReferenceInput'

interface Props {
  engine?: StudioEngine
  reference: StudioReference | null
  onReference: (file: File) => void
  onClearReference: () => void
  referenceText: string
  onReferenceText: (value: string) => void
  cloneStyle: string
  onCloneStyle: (value: string) => void
  disabled: boolean
}

/** Reference-clip controls for the voice cloning mode. */
export function CloneFields({
  engine, reference, onReference, onClearReference, referenceText, onReferenceText,
  cloneStyle, onCloneStyle, disabled,
}: Props) {
  // Qwen3-TTS Base reference cloning rejects `instruct`, so style has no effect.
  const noStyle = engine === 'qwen3'
  return (
    <>
      <div className="vs-field">
        <div className="vs-field-head">
          <span className="vs-label">参考音频</span>
          <span className="vs-count">一段干净人声效果最好</span>
        </div>
        <VoiceReferenceInput
          reference={reference}
          onPick={onReference}
          onClear={onClearReference}
          disabled={disabled}
        />
      </div>
      <div className={`vs-field-row${noStyle ? ' is-single' : ''}`}>
        <div className="vs-field">
          <span className="vs-label">
            参考音频文字
            <span className="vs-optional">{noStyle ? 'Qwen3 必填' : '可选'}</span>
          </span>
          <ClearableInput
            ariaLabel="参考音频文字"
            value={referenceText}
            onChange={onReferenceText}
            disabled={disabled}
            placeholder={noStyle
              ? '请逐字填写参考音频里说的话，Qwen3 用它来克隆原声'
              : '音频里说的内容，可提升相似度'}
          />
          {noStyle && (
            <span className="vs-count">需填写逐字稿才能复制音色与语种；Qwen3 克隆不支持额外风格指令</span>
          )}
        </div>
        {!noStyle && (
          <div className="vs-field">
            <span className="vs-label">风格 / 情绪<span className="vs-optional">可选</span></span>
            <ClearableInput
              ariaLabel="克隆风格"
              value={cloneStyle}
              onChange={onCloneStyle}
              disabled={disabled}
              placeholder="例如：语速稍快，语气俏皮"
            />
          </div>
        )}
      </div>
    </>
  )
}

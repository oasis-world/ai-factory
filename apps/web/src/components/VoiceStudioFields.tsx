import type { StudioReference, VoiceMode } from '../lib/voiceStudio'
import type { StudioEngine } from '../lib/voiceStudioEngines'
import { SAMPLE_TEXTS_BY_LANGUAGE, VOICE_IDEAS_BY_LANGUAGE } from '../lib/voiceLanguages'
import type { VoiceLanguage } from '../lib/voiceLanguages'
import { ClearableInput, ClearableTextarea } from './VoiceTextInputs'
import { VoiceReferenceInput } from './VoiceReferenceInput'
import { VoicePresetFields } from './VoicePresetFields'

export interface Props {
  mode: VoiceMode
  engine?: StudioEngine
  language: VoiceLanguage
  disabled: boolean
  description: string
  descriptionId: string
  onDescription: (value: string) => void
  onDescriptionIdea: (id: string) => void
  speaker: string
  onSpeaker: (value: string) => void
  instruction: string
  onInstruction: (value: string) => void
  reference: StudioReference | null
  onReference: (file: File) => void
  onClearReference: () => void
  referenceText: string
  onReferenceText: (value: string) => void
  cloneStyle: string
  onCloneStyle: (value: string) => void
  text: string
  onText: (value: string) => void
}

function DesignFields({
  language, description, descriptionId, onDescription, onDescriptionIdea, disabled,
}: {
  language: VoiceLanguage
  description: string
  descriptionId: string
  onDescription: (value: string) => void
  onDescriptionIdea: (id: string) => void
  disabled: boolean
}) {
  const ideas = VOICE_IDEAS_BY_LANGUAGE[language]
  return (
    <div className="vs-field">
      <div className="vs-field-head">
        <span className="vs-label">音色描述</span>
        <span className="vs-count">{description.length}/240</span>
      </div>
      <ClearableTextarea
        ariaLabel="音色描述"
        rows={3}
        maxLength={240}
        disabled={disabled}
        value={description}
        onChange={onDescription}
        placeholder="描述声音的气质、年龄、语速与情绪…"
      />
      <div className="vs-chips" aria-label="音色灵感">
        {ideas.map((idea) => (
          <button
            type="button"
            key={idea.id}
            className={`vs-chip${descriptionId === idea.id ? ' is-active' : ''}`}
            disabled={disabled}
            onClick={() => onDescriptionIdea(idea.id)}
          >
            {idea.label}
          </button>
        ))}
      </div>
    </div>
  )
}

function CloneFields({
  reference, onReference, onClearReference, referenceText, onReferenceText,
  cloneStyle, onCloneStyle, disabled,
}: Pick<Props, 'reference' | 'onReference' | 'onClearReference'
  | 'referenceText' | 'onReferenceText' | 'cloneStyle' | 'onCloneStyle' | 'disabled'>) {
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
      <div className="vs-field-row">
        <div className="vs-field">
          <span className="vs-label">参考音频文字<span className="vs-optional">可选</span></span>
          <ClearableInput
            ariaLabel="参考音频文字"
            value={referenceText}
            onChange={onReferenceText}
            disabled={disabled}
            placeholder="音频里说的内容，可提升相似度"
          />
        </div>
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
      </div>
    </>
  )
}

/** Mode-specific voice controls plus the shared audition script. */
export function VoiceStudioFields(props: Props) {
  const { mode, engine, language, disabled, text, onText } = props
  const samples = SAMPLE_TEXTS_BY_LANGUAGE[language]
  return (
    <>
      {mode === 'design' && (
        <DesignFields
          language={language}
          description={props.description}
          descriptionId={props.descriptionId}
          onDescription={props.onDescription}
          onDescriptionIdea={props.onDescriptionIdea}
          disabled={disabled}
        />
      )}
      {mode === 'preset' && (
        <VoicePresetFields
          engine={engine}
          language={language}
          speaker={props.speaker}
          onSpeaker={props.onSpeaker}
          instruction={props.instruction}
          onInstruction={props.onInstruction}
          disabled={disabled}
        />
      )}
      {mode === 'clone' && (
        <CloneFields
          reference={props.reference}
          onReference={props.onReference}
          onClearReference={props.onClearReference}
          referenceText={props.referenceText}
          onReferenceText={props.onReferenceText}
          cloneStyle={props.cloneStyle}
          onCloneStyle={props.onCloneStyle}
          disabled={disabled}
        />
      )}
      <div className="vs-field">
        <div className="vs-field-head">
          <span className="vs-label">试听台词</span>
          <span className="vs-count">{text.trim().length} 字</span>
        </div>
        <ClearableTextarea
          ariaLabel="试听台词"
          rows={3}
          value={text}
          onChange={onText}
          disabled={disabled}
          placeholder="输入想让这个声音朗读的台词…"
        />
        <div className="vs-chips">
          {samples.map((sample) => (
            <button
              type="button"
              key={sample.label}
              className={`vs-chip${text === sample.text ? ' is-active' : ''}`}
              disabled={disabled}
              onClick={() => onText(sample.text)}
            >
              {sample.label}
            </button>
          ))}
        </div>
      </div>
    </>
  )
}

import { Icon } from './Icon'
import { engineRank, VOICE_MODES, type StudioVoice, type StudioWorkflow, type VoiceMode } from '../lib/voiceStudio'
import type { StudioEngine } from '../lib/voiceStudioEngines'
import type { VoiceLanguage } from '../lib/voiceLanguages'
import type { VoiceProgress } from '../lib/useVoiceStudioRun'
import { VoiceLanguagePicker } from './VoiceLanguagePicker'
import { VoiceNameField } from './VoiceNameField'
import { VoiceStudioFields, type Props as VoiceFieldsProps } from './VoiceStudioFields'
import { VoiceResultCard } from './VoiceResultCard'

type FieldValues = Omit<VoiceFieldsProps, 'mode' | 'language' | 'disabled'>

interface Props {
  online: boolean
  loading: boolean
  workflows: StudioWorkflow[]
  language: VoiceLanguage
  onLanguage: (language: VoiceLanguage) => void
  languageCounts?: Partial<Record<VoiceLanguage, number>>
  voiceName: string
  onVoiceName: (name: string) => void
  onShuffleName: () => void
  mode: VoiceMode
  onMode: (mode: VoiceMode) => void
  engine?: StudioEngine
  workflowPath: string
  onWorkflow: (path: string) => void
  fields: FieldValues
  generating: boolean
  progress: VoiceProgress | null
  error: string; canGenerate: boolean
  onGenerate: () => void
  onStop: () => void
  latest: StudioVoice | null
  pendingVoice?: StudioVoice | null
  onApprove?: () => void
  onReject?: () => void
}

const EMPTY_HINTS: Record<VoiceMode, string> = {
  design: '未找到描述造声工作流。请在 ComfyUI 中保存 MLXVoiceClone（VoxCPM2 / Qwen3-TTS / Ming-3.0）描述造声工作流（如 07_音频/tts_ming3_design.json）。',
  clone: '未找到参考克隆工作流。请在 ComfyUI 中保存带 LoadAudio 的 MLXVoiceClone 克隆工作流（如 07_音频/tts_ming3_clone.json、07_音频/tts_qwen3_clone.json）。',
  preset: '未找到预设音色工作流。请在 ComfyUI 中保存 Caramel-2 / Kokoro-82M / Ming-3.0 / Qwen3-TTS 预设音色工作流（如 07_音频/tts_caramel2_preset.json）。',
}

const GENERATE_LABELS: Record<VoiceMode, string> = {
  design: '生成这个音色',
  clone: '克隆并试听',
  preset: '合成试听',
}

const RUN_LABELS: Record<VoiceMode, string> = {
  design: '正在调制新音色…',
  clone: '正在克隆这个声音…',
  preset: '正在合成试听声音…',
}

/** Composer panel: mode switch, engine picker, mode fields and run actions. */
export function VoiceStudioForm({
  online, loading, workflows, language, onLanguage, languageCounts,
  voiceName, onVoiceName, onShuffleName, mode, onMode, engine, workflowPath, onWorkflow,
  fields, generating, progress, error, canGenerate, onGenerate, onStop, latest,
  pendingVoice, onApprove, onReject,
}: Props) {
  const modeWorkflows = workflows.filter((item) => item.mode === mode)
    .sort((a, b) => engineRank(a) - engineRank(b) || a.name.localeCompare(b.name, 'zh-CN'))
  const ready = online && !loading && modeWorkflows.length > 0
  const stepRatio = progress?.stepMax
    ? Math.min(1, Math.max(0, (progress.step ?? 0) / progress.stepMax))
    : 0
  const percent = progress?.total
    ? Math.min(100, Math.round(((progress.done + stepRatio) / progress.total) * 100))
    : 0
  const indeterminate = generating && !progress?.stepMax && (progress?.done ?? 0) === 0

  return (
    <section className="vs-panel vs-compose" aria-label="音色创作台">
      <VoiceLanguagePicker
        language={language}
        onLanguage={onLanguage}
        disabled={generating}
        counts={languageCounts}
      />

      <div className="vs-modes" role="group" aria-label="创作方式">
        {VOICE_MODES.map((item) => (
          <button
            type="button"
            key={item.id}
            className={`vs-mode${mode === item.id ? ' is-active' : ''}`}
            aria-pressed={mode === item.id}
            disabled={generating}
            onClick={() => onMode(item.id)}
          >
            <span className="vs-mode-icon"><Icon name={item.icon} size={17} /></span>
            <strong>{item.label}</strong>
            <span className="vs-mode-hint">{item.hint}</span>
          </button>
        ))}
      </div>

      {loading && (
        <p className="vs-notice is-loading">正在连接本地 ComfyUI 并读取 TTS 工作流…</p>
      )}
      {!loading && !online && (
        <p className="vs-notice">
          暂时连接不到本机 ComfyUI。请先启动它，再点击右上角的刷新按钮。
        </p>
      )}
      {!loading && online && modeWorkflows.length === 0 && (
        <p className="vs-notice">{EMPTY_HINTS[mode]}</p>
      )}

      {ready && modeWorkflows.length > 1 && (
        <div className="vs-engine-row">
          <span className="vs-engine-label">生成引擎</span>
          <div className="vs-engine-pills" role="radiogroup" aria-label="生成引擎">
            {modeWorkflows.map((item) => (
              <button
                type="button"
                key={item.path}
                role="radio"
                aria-checked={workflowPath === item.path}
                className={`vs-engine-pill${workflowPath === item.path ? ' is-active' : ''}`}
                disabled={generating}
                onClick={() => onWorkflow(item.path)}
              >
                {item.engineLabel}
              </button>
            ))}
          </div>
        </div>
      )}

      {ready && (
        <>
          <VoiceStudioFields
            {...fields}
            mode={mode}
            engine={engine}
            language={language}
            disabled={generating}
          />

          {generating && progress && (
            <div className="vs-progress" role="status" aria-live="polite">
              <div className="vs-progress-head">
                <span>{RUN_LABELS[mode]}</span>
                <strong>{indeterminate ? '处理中' : `${percent}%`}</strong>
              </div>
              <div className="vs-progress-track">
                <div
                  className={`vs-progress-fill${indeterminate ? ' is-indeterminate' : ''}`}
                  style={indeterminate ? undefined : { width: `${percent}%` }}
                />
              </div>
            </div>
          )}

          {error && <p className="vs-error" role="alert">{error}</p>}

          <VoiceNameField
            language={language}
            name={voiceName}
            onName={onVoiceName}
            onShuffle={onShuffleName}
            disabled={generating}
            onEnter={canGenerate ? onGenerate : undefined}
            generateLabel={generating ? RUN_LABELS[mode] : GENERATE_LABELS[mode]}
            generating={generating}
            canGenerate={canGenerate}
            onGenerate={onGenerate}
            onStop={onStop}
          />
        </>
      )}

      {error && !ready && <p className="vs-error" role="alert">{error}</p>}
      {pendingVoice && !generating ? (
        <VoiceResultCard
          voice={pendingVoice}
          pending
          onApprove={onApprove}
          onReject={onReject}
        />
      ) : (latest && !generating && <VoiceResultCard voice={latest} />)}
    </section>
  )
}

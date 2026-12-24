import { useState } from 'react'
import { audioUrl } from '../lib/comfyAudio'
import { QWEN_SPEAKERS } from '../lib/comicVoiceTypes'
import { useVoiceDescriptionDraft } from '../lib/voiceStudioDraft'
import { useVoiceReference } from '../lib/useVoiceReference'
import { useVoiceStudioRun } from '../lib/useVoiceStudioRun'
import {
  buildVoiceTitle, loadStudioVoices, SAMPLE_TEXTS, saveStudioVoices,
} from '../lib/voiceStudio'
import type { StudioVoice, VoiceMode } from '../lib/voiceStudio'
import { VoiceLibrary } from './VoiceLibrary'
import { VoiceStudioForm } from './VoiceStudioForm'
import { VoiceStudioHeader } from './VoiceStudioHeader'
import '../styles/voice-studio.css'
import '../styles/voice-studio-fields.css'
import '../styles/voice-studio-library.css'
import '../styles/confirm-popover.css'

function newId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

/** Home tab 3: craft new voice timbres from local ComfyUI TTS workflows. */
export function VoiceStudio() {
  const run = useVoiceStudioRun()
  const online = !!run.status
  const [mode, setMode] = useState<VoiceMode>('design')
  const [workflowByMode, setWorkflowByMode] = useState<Record<VoiceMode, string>>({
    design: '', clone: '', preset: '',
  })
  const {
    description, descriptionId, setDescription, selectIdea,
  } = useVoiceDescriptionDraft()
  const [speaker, setSpeaker] = useState('Vivian')
  const [instruction, setInstruction] = useState('')
  const [referenceText, setReferenceText] = useState('')
  const [cloneStyle, setCloneStyle] = useState('')
  const { reference, pickReference, clearReference } = useVoiceReference()
  const [text, setText] = useState<string>(SAMPLE_TEXTS[0].text)
  const [voices, setVoices] = useState<StudioVoice[]>(() => loadStudioVoices())
  const [latest, setLatest] = useState<StudioVoice | null>(null)
  const [reusingId, setReusingId] = useState('')

  const modeWorkflows = run.workflows.filter((item) => item.mode === mode)
  const workflowPath = modeWorkflows.some((item) => item.path === workflowByMode[mode])
    ? workflowByMode[mode]
    : (modeWorkflows[0]?.path ?? '')
  const selectedWorkflow = modeWorkflows.find((item) => item.path === workflowPath)
  const canGenerate = !!workflowPath && !!text.trim() && (
    mode === 'design' ? !!description.trim()
      : mode === 'clone' ? !!reference
        : !!speaker
  )

  const changeMode = (next: VoiceMode) => {
    setMode(next)
    run.setError('')
  }

  const handleGenerate = async () => {
    if (!canGenerate || run.generating) return
    const result = await run.generate({
      mode,
      workflowPath,
      text,
      description: mode === 'clone' ? cloneStyle : description,
      instruction,
      speaker,
      referenceFile: reference?.file ?? null,
      referenceText,
    })
    if (!result) return
    const speakerInfo = QWEN_SPEAKERS.find((item) => item.id === speaker)
    const descUsed = mode === 'design' ? description.trim()
      : mode === 'clone' ? cloneStyle.trim()
        : instruction.trim()
    const voice: StudioVoice = {
      id: newId(),
      title: buildVoiceTitle({
        mode,
        description: mode === 'preset' ? instruction : descUsed,
        speakerLabel: mode === 'preset' ? (speakerInfo?.label ?? speaker) : '',
        referenceName: reference?.file.name ?? '',
      }),
      mode,
      engineLabel: selectedWorkflow?.engineLabel ?? 'TTS',
      workflowName: selectedWorkflow?.name ?? workflowPath.split('/').pop() ?? '',
      description: descUsed,
      text: text.trim(),
      speaker: mode === 'preset' ? speaker : undefined,
      speakerLabel: mode === 'preset' ? speakerInfo?.label : undefined,
      referenceName: mode === 'clone' ? reference?.file.name : undefined,
      audio: result.audio,
      seed: result.seed,
      createdAt: Date.now(),
      durationMs: result.durationMs,
    }
    setLatest(voice)
    setVoices((prev) => {
      const next = [voice, ...prev].slice(0, 60)
      saveStudioVoices(next)
      return next
    })
  }

  const handleDelete = (id: string) => {
    setVoices((prev) => {
      const next = prev.filter((item) => item.id !== id)
      saveStudioVoices(next)
      return next
    })
    setLatest((prev) => (prev?.id === id ? null : prev))
  }

  const handleRename = (id: string, title: string) => {
    const nextTitle = title.trim()
    if (!nextTitle) return
    setVoices((prev) => {
      const next = prev.map((item) => (item.id === id ? { ...item, title: nextTitle } : item))
      saveStudioVoices(next)
      return next
    })
    setLatest((prev) => (prev?.id === id ? { ...prev, title: nextTitle } : prev))
  }

  const handleReuse = async (voice: StudioVoice) => {
    if (reusingId) return
    setReusingId(voice.id)
    run.setError('')
    try {
      const response = await fetch(audioUrl(voice.audio))
      const contentType = response.headers.get('content-type') ?? ''
      if (!response.ok || contentType.includes('text/html')) throw new Error('audio fetch failed')
      const blob = await response.blob()
      const ext = voice.audio.filename.split('.').pop()?.toLowerCase() || 'wav'
      const safeTitle = voice.title.slice(0, 12).replace(/[\\/:*?"<>|]/g, '')
      const file = new File([blob], `参考-${safeTitle || '音色'}.${ext}`, {
        type: blob.type || 'audio/wav',
      })
      pickReference(file)
      changeMode('clone')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch {
      run.setError('无法读取这个音色作为参考音频，请确认本机 ComfyUI 仍在运行。')
    } finally {
      setReusingId('')
    }
  }

  return (
    <section className="voice-studio" aria-label="创作音色">
      <VoiceStudioHeader
        online={online}
        loading={run.loadingWorkflows}
        workflowCount={run.workflows.length}
        onRefresh={() => void run.refresh()}
      />

      <div className="vs-grid">
        <VoiceStudioForm
          online={online}
          loading={run.loadingWorkflows}
          workflows={run.workflows}
          mode={mode}
          onMode={changeMode}
          workflowPath={workflowPath}
          onWorkflow={(path) => setWorkflowByMode((prev) => ({ ...prev, [mode]: path }))}
          fields={{
            description,
            descriptionId,
            onDescription: setDescription,
            onDescriptionIdea: selectIdea,
            speaker,
            onSpeaker: setSpeaker,
            instruction,
            onInstruction: setInstruction,
            reference,
            onReference: pickReference,
            onClearReference: clearReference,
            referenceText,
            onReferenceText: setReferenceText,
            cloneStyle,
            onCloneStyle: setCloneStyle,
            text,
            onText: setText,
          }}
          generating={run.generating}
          progress={run.progress}
          error={run.error || run.connectError}
          canGenerate={canGenerate}
          onGenerate={() => void handleGenerate()}
          onStop={run.stop}
          latest={latest}
        />
        <VoiceLibrary
          voices={voices}
          onDelete={handleDelete}
          onRename={handleRename}
          onReuse={(voice) => void handleReuse(voice)}
          reusingId={reusingId}
        />
      </div>
    </section>
  )
}

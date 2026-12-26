import { useState } from 'react'
import { audioUrl } from '../lib/comfyAudio'
import { QWEN_SPEAKERS } from '../lib/comicVoiceTypes'
import { useVoiceDescriptionDraft } from '../lib/voiceStudioDraft'
import { useVoiceReference } from '../lib/useVoiceReference'
import { useVoiceStudioRun } from '../lib/useVoiceStudioRun'
import { useVoiceStudioLibrary } from '../lib/useVoiceStudioLibrary'
import { persistReferenceClip, SAMPLE_TEXTS, type StudioVoice, type VoiceMode } from '../lib/voiceStudio'
import { SAMPLE_TEXTS_BY_LANGUAGE, speakersForLanguage, voiceLanguageOf, type VoiceLanguage } from '../lib/voiceLanguages'
import { pickVoiceName } from '../lib/voiceNames'
import { VoiceLibrary, type VoiceFilter } from './VoiceLibrary'
import { VoiceStudioForm } from './VoiceStudioForm'
import { VoiceStudioHeader } from './VoiceStudioHeader'
import '../styles/voice-studio.css'
import '../styles/voice-studio-fields.css'
import '../styles/voice-studio-library.css'
import '../styles/voice-studio-languages.css'
import '../styles/confirm-popover.css'

/** Home tab 3: craft named voice timbres per language from local ComfyUI TTS workflows. */
export function VoiceStudio() {
  const run = useVoiceStudioRun()
  const library = useVoiceStudioLibrary()
  const online = !!run.status
  const [language, setLanguage] = useState<VoiceLanguage>('mandarin')
  const [mode, setMode] = useState<VoiceMode>('design')
  const [workflowByMode, setWorkflowByMode] = useState<Record<VoiceMode, string>>({ design: '', clone: '', preset: '' })
  const { description, descriptionId, setDescription, selectIdea } = useVoiceDescriptionDraft(language)
  const [speaker, setSpeaker] = useState('Vivian')
  const [instruction, setInstruction] = useState('')
  const [referenceText, setReferenceText] = useState('')
  const [cloneStyle, setCloneStyle] = useState('')
  const { reference, pickReference, clearReference } = useVoiceReference()
  const [text, setText] = useState<string>(SAMPLE_TEXTS[0].text)
  const [libraryFilter, setLibraryFilter] = useState<VoiceFilter>('all')
  const [reusingId, setReusingId] = useState('')
  const [pendingVoice, setPendingVoice] = useState<StudioVoice | null>(null)

  const modeWorkflows = run.workflows.filter((item) => item.mode === mode)
  const workflowPath = modeWorkflows.some((item) => item.path === workflowByMode[mode])
    ? workflowByMode[mode]
    : (modeWorkflows[0]?.path ?? '')
  const selectedWorkflow = modeWorkflows.find((item) => item.path === workflowPath)
  const canGenerate = !!workflowPath && !!text.trim() && (mode === 'design'
    ? !!description.trim() : mode === 'clone' ? !!reference : !!speaker)

  const changeMode = (next: VoiceMode) => {
    setMode(next)
    run.setError('')
  }

  const changeLanguage = (next: VoiceLanguage) => {
    setLanguage(next)
    library.setVoiceName(pickVoiceName(next, library.usedTitles))
    setText(SAMPLE_TEXTS_BY_LANGUAGE[next][0].text)
    const allowed = speakersForLanguage(next)
    if (!allowed.some((item) => item.id === speaker)) setSpeaker(allowed[0]?.id ?? '')
    run.setError('')
  }

  const shuffleName = () => {
    library.setVoiceName((prev) => pickVoiceName(language, library.usedTitles, prev))
  }

  const handleGenerate = async () => {
    if (!canGenerate || run.generating) return
    setPendingVoice(null)
    const result = await run.generate({
      mode,
      language,
      workflowPath,
      text,
      description: mode === 'clone' ? cloneStyle : description,
      instruction,
      speaker,
      referenceFile: reference?.file ?? null,
      referenceText,
    })
    if (!result) return
    const referenceRef = mode === 'clone' && reference?.file ? await persistReferenceClip(reference.file) : undefined
    const speakerInfo = QWEN_SPEAKERS.find((item) => item.id === speaker)
    const descUsed = mode === 'design' ? description.trim()
      : mode === 'clone' ? cloneStyle.trim()
        : instruction.trim()
    const voice: StudioVoice = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      title: library.voiceName.trim() || pickVoiceName(language, library.usedTitles),
      language, mode,
      engineLabel: selectedWorkflow?.engineLabel ?? 'TTS',
      workflowName: selectedWorkflow?.name ?? workflowPath.split('/').pop() ?? '',
      description: descUsed, text: text.trim(),
      speaker: mode === 'preset' ? speaker : undefined,
      speakerLabel: mode === 'preset' ? speakerInfo?.label : undefined,
      referenceName: mode === 'clone' ? reference?.file.name : undefined, referenceRef,
      referenceText: mode === 'clone' ? referenceText.trim() || undefined : undefined,
      audio: result.audio, seed: result.seed,
      createdAt: Date.now(),
      durationMs: result.durationMs,
    }
    setPendingVoice(voice)
  }

  const approveVoice = () => {
    if (!pendingVoice) return
    library.add(pendingVoice)
    setLibraryFilter(voiceLanguageOf(pendingVoice.language)); setPendingVoice(null)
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
      pickReference(file); changeMode('clone'); window.scrollTo({ top: 0, behavior: 'smooth' })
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
          language={language}
          onLanguage={changeLanguage}
          languageCounts={library.languageCounts}
          voiceName={library.voiceName}
          onVoiceName={library.setVoiceName}
          onShuffleName={shuffleName}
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
          latest={library.latest}
          pendingVoice={pendingVoice}
          onApprove={approveVoice}
          onReject={() => setPendingVoice(null)}
        />
        <VoiceLibrary
          voices={library.voices}
          onDelete={library.remove}
          onDeleteAll={library.clearAll}
          onRename={library.rename}
          onShuffleTitle={library.shuffleTitle}
          onReuse={(voice) => void handleReuse(voice)}
          reusingId={reusingId}
          filter={libraryFilter}
          onFilter={setLibraryFilter}
        />
      </div>
    </section>
  )
}

import { useState } from 'react'
import { putStudioVoice } from '../lib/studioVoiceIdb'
import { buildStudioVoice } from '../lib/voiceStudioRecord'
import { useVoiceCloudSync } from '../lib/useVoiceCloudSync'
import { useVoiceStudioReuse } from '../lib/useVoiceStudioReuse'
import { useVoiceDescriptionDraft } from '../lib/voiceStudioDraft'
import { useVoiceAuditionDraft } from '../lib/voiceAuditionDraft'
import { useVoiceReference } from '../lib/useVoiceReference'
import { useVoiceStudioRun } from '../lib/useVoiceStudioRun'
import { useVoiceStudioLibrary } from '../lib/useVoiceStudioLibrary'
import type { StudioEngine } from '../lib/voiceStudioEngines'
import { speakersForLanguage, voiceLanguageOf, type VoiceLanguage } from '../lib/voiceLanguages'
import type { StudioVoice, VoiceMode } from '../lib/voiceStudio'
import { pickVoiceName } from '../lib/voiceNames'
import { type VoiceFilter } from './VoiceLibrary'
import { VoiceStudioForm } from './VoiceStudioForm'
import { VoiceStudioHeader } from './VoiceStudioHeader'
import { VoiceStudioLibraryPanel } from './VoiceStudioLibraryPanel'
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
  const { text, textId, setText, selectTag: selectTextTag } = useVoiceAuditionDraft(language)
  const [libraryFilter, setLibraryFilter] = useState<VoiceFilter>('all')
  const [pendingVoice, setPendingVoice] = useState<StudioVoice | null>(null)
  const cloud = useVoiceCloudSync()

  const modeWorkflows = run.workflows.filter((item) => item.mode === mode)
  const workflowPath = modeWorkflows.some((item) => item.path === workflowByMode[mode])
    ? workflowByMode[mode]
    : (modeWorkflows[0]?.path ?? '')
  const selectedWorkflow = modeWorkflows.find((item) => item.path === workflowPath); const selectedEngine = selectedWorkflow?.engine as StudioEngine | undefined
  const canGenerate = !!workflowPath && !!text.trim() && (mode === 'design'
    ? !!description.trim() : mode === 'clone'
      ? !!reference && (selectedEngine !== 'qwen3' || !!referenceText.trim()) : !!speaker)

  const changeMode = (next: VoiceMode) => {
    setMode(next)
    run.setError('')
  }

  const changeLanguage = (next: VoiceLanguage) => {
    setLanguage(next)
    library.setVoiceName(pickVoiceName(next, library.usedTitles))
    const allowed = speakersForLanguage(next)
    if (!allowed.some((item) => item.id === speaker)) setSpeaker(allowed[0]?.id ?? '')
    run.setError('')
  }

  const changeWorkflow = (path: string) => {
    setWorkflowByMode((prev) => ({ ...prev, [mode]: path }))
    run.setError('')
  }

  const { handleReuse, reusingId } = useVoiceStudioReuse(pickReference, changeMode, run.setError)

  const shuffleName = () => {
    library.setVoiceName((prev) => pickVoiceName(language, library.usedTitles, prev))
  }

  const handleGenerate = async () => {
    if (!canGenerate || run.generating) return
    setPendingVoice(null)
    cloud.reset()
    // Qwen3-TTS reference cloning cannot take a style instruct.
    const effectiveCloneStyle = selectedEngine === 'qwen3' ? '' : cloneStyle
    const result = await run.generate({
      mode,
      engine: selectedEngine,
      language,
      workflowPath,
      text,
      description: mode === 'clone' ? effectiveCloneStyle : description,
      instruction,
      speaker,
      referenceFile: reference?.file ?? null,
      referenceText,
    })
    if (!result) return
    const voice = await buildStudioVoice({
      title: library.voiceName.trim() || pickVoiceName(language, library.usedTitles),
      language, mode,
      engineLabel: selectedWorkflow?.engineLabel ?? 'TTS',
      workflowName: selectedWorkflow?.name ?? workflowPath.split('/').pop() ?? '',
      description, text, speaker, instruction, cloneStyle: effectiveCloneStyle,
      referenceName: reference?.file.name, referenceFile: reference?.file, referenceText,
      result,
    })
    setPendingVoice(voice)
  }

  const approveVoice = () => {
    if (!pendingVoice) return
    const voice = pendingVoice
    library.add(voice)
    setLibraryFilter(voiceLanguageOf(voice.language))
    setPendingVoice(null)
    void putStudioVoice(voice).catch(() => { /* localStorage + cloud still save it */ })
    void cloud.sync(voice)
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
          engine={selectedEngine}
          workflowPath={workflowPath}
          onWorkflow={changeWorkflow}
          fields={{
            description, descriptionId, onDescription: setDescription, onDescriptionIdea: selectIdea, speaker, onSpeaker: setSpeaker,
            instruction, onInstruction: setInstruction, reference, onReference: pickReference, onClearReference: clearReference,
            referenceText, onReferenceText: setReferenceText, cloneStyle, onCloneStyle: setCloneStyle,
            text, textId, onText: setText, onTextTag: selectTextTag,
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
          cloudUploading={cloud.uploading}
          cloudNote={cloud.note}
          cloudError={cloud.error}
          onRetryCloud={() => library.latest && void cloud.sync(library.latest)}
        />
        <VoiceStudioLibraryPanel
          library={library}
          filter={libraryFilter}
          onFilter={setLibraryFilter}
          onReuse={(voice) => void handleReuse(voice)}
          reusingId={reusingId}
        />
      </div>
    </section>
  )
}

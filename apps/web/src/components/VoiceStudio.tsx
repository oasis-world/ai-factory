import { useState } from 'react'
import { deleteCloudVoice, deleteCloudVoices } from '../lib/cloudVoiceDelete'
import { renameCloudVoice } from '../lib/cloudVoiceRename'
import { clearStudioVoices, deleteStudioVoice, putStudioVoice } from '../lib/studioVoiceIdb'
import { buildStudioVoice } from '../lib/voiceStudioRecord'
import { useVoiceCloudSync } from '../lib/useVoiceCloudSync'
import { useVoiceStudioReuse } from '../lib/useVoiceStudioReuse'
import { useVoiceDescriptionDraft } from '../lib/voiceStudioDraft'
import { useVoiceReference } from '../lib/useVoiceReference'
import { useVoiceStudioRun } from '../lib/useVoiceStudioRun'
import { useVoiceStudioLibrary } from '../lib/useVoiceStudioLibrary'
import { SAMPLE_TEXTS, type StudioVoice, type VoiceMode } from '../lib/voiceStudio'
import { engineSupportsLanguage, syncSpeakerFor, type StudioEngine } from '../lib/voiceStudioEngines'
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
  const [pendingVoice, setPendingVoice] = useState<StudioVoice | null>(null)
  const cloud = useVoiceCloudSync()

  const modeWorkflows = run.workflows.filter((item) => item.mode === mode)
  const workflowPath = modeWorkflows.some((item) => item.path === workflowByMode[mode])
    ? workflowByMode[mode]
    : (modeWorkflows[0]?.path ?? '')
  const selectedWorkflow = modeWorkflows.find((item) => item.path === workflowPath); const selectedEngine = selectedWorkflow?.engine as StudioEngine | undefined
  const canGenerate = !!workflowPath && !!text.trim() && (mode === 'design'
    ? !!description.trim() : mode === 'clone' ? !!reference : !!speaker)

  const syncSpeaker = (engine: StudioEngine | undefined, next: VoiceLanguage) => {
    const patch = syncSpeakerFor(engine, next, speaker, instruction)
    if (patch.speaker !== undefined) setSpeaker(patch.speaker)
    if (patch.instruction !== undefined) setInstruction(patch.instruction)
  }

  const changeMode = (next: VoiceMode) => {
    setMode(next)
    const nextWorkflow = run.workflows.find((item) => item.mode === next)
    syncSpeaker(nextWorkflow?.engine as StudioEngine | undefined, language)
    run.setError('')
  }

  const changeLanguage = (next: VoiceLanguage) => {
    setLanguage(next)
    library.setVoiceName(pickVoiceName(next, library.usedTitles))
    setText(SAMPLE_TEXTS_BY_LANGUAGE[next][0].text)
    const allowed = speakersForLanguage(next)
    if (!allowed.some((item) => item.id === speaker)) setSpeaker(allowed[0]?.id ?? '')
    syncSpeaker(selectedEngine, next)
    run.setError('')
  }

  const changeWorkflow = (path: string) => {
    setWorkflowByMode((prev) => ({ ...prev, [mode]: path }))
    const next = run.workflows.find((item) => item.path === path)
    syncSpeaker(next?.engine as StudioEngine | undefined, language)
    run.setError('')
  }

  const { handleReuse, reusingId } = useVoiceStudioReuse(pickReference, changeMode, run.setError)

  const shuffleName = () => {
    library.setVoiceName((prev) => pickVoiceName(language, library.usedTitles, prev))
  }

  const handleGenerate = async () => {
    if (!canGenerate || run.generating) return
    if (selectedEngine && !engineSupportsLanguage(selectedEngine, language)) {
      run.setError('当前生成引擎不支持这个语种，请切换语种或换一个生成引擎。')
      return
    }
    setPendingVoice(null)
    cloud.reset()
    const result = await run.generate({
      mode,
      engine: selectedEngine,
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
    const voice = await buildStudioVoice({
      title: library.voiceName.trim() || pickVoiceName(language, library.usedTitles),
      language, mode, engine: selectedEngine,
      engineLabel: selectedWorkflow?.engineLabel ?? 'TTS',
      workflowName: selectedWorkflow?.name ?? workflowPath.split('/').pop() ?? '',
      description, text, speaker, instruction, cloneStyle,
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

  const renameVoice = (id: string, title: string) => {
    const next = library.rename(id, title)
    if (next) void renameCloudVoice(id, next)
  }

  const shuffleVoiceTitle = (id: string) => {
    const next = library.shuffleTitle(id)
    if (next) void renameCloudVoice(id, next)
  }

  const removeVoice = (id: string) => {
    library.remove(id); void deleteStudioVoice(id).catch(() => {}); void deleteCloudVoice(id)
  }

  const clearAllVoices = () => {
    const ids = library.voices.map((item) => item.id)
    library.clearAll(); void clearStudioVoices().catch(() => {}); void deleteCloudVoices(ids)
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
            referenceText, onReferenceText: setReferenceText, cloneStyle, onCloneStyle: setCloneStyle, text, onText: setText,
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
        <VoiceLibrary
          voices={library.voices}
          onDelete={removeVoice}
          onDeleteAll={clearAllVoices}
          onRename={renameVoice}
          onShuffleTitle={shuffleVoiceTitle}
          onReuse={(voice) => void handleReuse(voice)}
          reusingId={reusingId}
          filter={libraryFilter}
          onFilter={setLibraryFilter}
        />
      </div>
    </section>
  )
}

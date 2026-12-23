import { useCallback } from 'react'
import { loadWorkflow } from './comfyClient'
import { randomizeSeeds } from './comfyWorkflowLibrary'
import {
  extractAudios, findLoadAudioNodeId, pickTtsSlot, setReferenceAudio,
} from './comfyAudio'
import {
  findDescriptionSlot, findSpeakerSlot, findStyleSlot,
} from './comfyVoiceInputs'
import { uploadMediaFile } from './comfyMux'
import { patchJob } from './comicJobs'
import { newId, type ComicProject } from './comicStore'
import { appendVoiceover, latestVoiceover } from './comicVoiceovers'
import { qwenSpeakerOf, voicePresetOf } from './comicVoiceTypes'
import { convertWorkflow } from './workflowConvert'
import type { VoiceRun } from './useVoiceRun'
import type { ComfyApiGraph } from './comfyTypes'
import type { S4Base } from './comicRenderTypes'

function extOf(filename: string, fallback: string): string {
  const ext = filename.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '')
  return ext && ext.length <= 5 ? ext : fallback
}

/** Everything card 07 needs for one synthesis run. */
export interface VoiceRenderOptions {
  text: string
  /** Reference-file preset id (clone workflows); '' when a file was uploaded. */
  voiceId: string
  referenceFile: File | null
  /** Qwen3-TTS preset speaker name; '' = leave the workflow's own choice. */
  speaker: string
  /** Voice-design description (Qwen VoiceDesign / VoxCPM2); '' = none. */
  voiceDescription: string
  /** Style instruction for CustomVoice nodes; '' = none. */
  instruct: string
}

/** Card 07 (part 1): text → speech through the selected TTS workflow. */
export function useComicVoice(base: S4Base, run: VoiceRun) {
  const {
    ttsWorkflows, submitAndPoll, fail, stopRequestedRef,
    setVoiceProgress, setVoiceBusyKind,
  } = run

  const renderVoice = useCallback(async (project: ComicProject, options: VoiceRenderOptions) => {
    const {
      voiceId, referenceFile, speaker, voiceDescription, instruct,
    } = options
    stopRequestedRef.current = false
    const narration = options.text.trim()
    if (!narration) { fail('请先输入要朗读的文字。'); return }
    if (!ttsWorkflows.status) {
      fail('连接不到本机 ComfyUI，请先启动它并点击「刷新连接」。'); return
    }
    const page = project.pages.find((item) => item.status === 'approved')
    if (!page) return
    const workflowPath = ttsWorkflows.selectedPath
    if (!workflowPath || !ttsWorkflows.workflows.some((item) => item.path === workflowPath)) {
      fail('请先选择文字转语音工作流（带文本输入与 SaveAudio/PreviewAudio 节点），再生成配音。')
      return
    }
    const workflowFile = workflowPath.split('/').pop() || workflowPath
    let converted: ReturnType<typeof convertWorkflow>
    try {
      converted = convertWorkflow(await loadWorkflow(workflowPath))
    } catch (cause) {
      fail(cause instanceof Error ? cause.message : String(cause)); return
    }
    const graph = structuredClone(converted.graph) as ComfyApiGraph
    const slot = pickTtsSlot(converted.slots)
    if (!slot) {
      fail('这个工作流找不到文本输入槽，无法注入配音文字。请换一个文字转语音工作流。'); return
    }
    graph[slot.nodeId].inputs[slot.inputName] = narration

    // Built-in voices first: a preset speaker name (Qwen3-TTS CustomVoice),
    // a voice-design description (Qwen VoiceDesign / VoxCPM2), and a style
    // instruction. Each is injected only when the workflow has that input.
    const speakerSlot = speaker ? findSpeakerSlot(graph) : null
    if (speakerSlot) graph[speakerSlot.nodeId].inputs[speakerSlot.inputName] = speaker
    const descriptionSlot = voiceDescription ? findDescriptionSlot(graph) : null
    if (descriptionSlot) {
      graph[descriptionSlot.nodeId].inputs[descriptionSlot.inputName] = voiceDescription
    }
    const styleSlot = instruct ? findStyleSlot(graph, descriptionSlot) : null
    if (styleSlot) graph[styleSlot.nodeId].inputs[styleSlot.inputName] = instruct

    // Voice: an uploaded reference clip wins, else the preset's file in
    // ComfyUI's input folder. Workflows without LoadAudio (built-in
    // speakers) simply ignore the reference.
    const preset = referenceFile ? undefined : voicePresetOf(voiceId)
    let referenceAudio = preset?.referenceAudio ?? ''
    let voiceLabel = ''
    if (referenceFile) {
      try {
        const name = `ai-factory-voice-${Date.now()}.${extOf(referenceFile.name, 'wav')}`
        referenceAudio = await uploadMediaFile(referenceFile, name)
        voiceLabel = `自定义：${referenceFile.name}`
      } catch (cause) {
        fail(cause instanceof Error ? cause.message : String(cause)); return
      }
    }
    const loadAudioId = findLoadAudioNodeId(graph)
    if (referenceAudio && loadAudioId && !setReferenceAudio(graph, loadAudioId, referenceAudio)) {
      fail('找不到参考音频输入，无法切换声音。请确认工作流里有 LoadAudio 节点。'); return
    }
    if (!voiceLabel && speakerSlot) {
      voiceLabel = qwenSpeakerOf(speaker)?.label ?? speaker
    }
    if (!voiceLabel && descriptionSlot && voiceDescription) {
      voiceLabel = `描述造声音：${voiceDescription}`
    }
    if (!voiceLabel) voiceLabel = preset?.label ?? ''
    const previous = latestVoiceover(project, page.id)
    if (previous) randomizeSeeds(graph)

    const signal = base.beginRun('s7-voice', 'comfyui', '生成配音中…', 'voice', {
      projectId: project.id, kind: 'comfy',
      detail: JSON.stringify({
        pageId: page.id, voiceId, voiceLabel, referenceAudio,
        speaker: speakerSlot ? speaker : '', voiceDescription: descriptionSlot ? voiceDescription : '',
        instruct: styleSlot ? instruct : '',
      }),
      workflowName: workflowFile, promptText: narration,
    })
    setVoiceBusyKind('voice')
    let failure = ''
    let submittedId = ''
    const startedAt = Date.now()
    try {
      const audios = await submitAndPoll(graph, signal, extractAudios,
        '等待 ComfyUI 生成配音超时（10 分钟）', (promptId) => {
          submittedId = promptId
          if (base.activeJobId.current) {
            patchJob(base.activeJobId.current, { promptId, panelId: page.id, promptText: narration })
          }
        })
      if (signal.aborted) return
      if (!audios[0]) throw new Error('配音已提交但没有返回音频文件。')
      base.update(base.projects.map((item) => item.id === project.id
        ? appendVoiceover(item, {
            id: newId(), pageId: page.id, text: narration, voiceId,
            voiceLabel: voiceLabel || '工作流默认声音', referenceAudio,
            speaker: speakerSlot ? speaker : undefined,
            voiceDescription: descriptionSlot ? voiceDescription : undefined,
            instruct: styleSlot ? instruct : undefined,
            promptId: submittedId, workflowName: workflowFile, audios,
            version: (previous?.version ?? 0) + 1,
            createdAt: Date.now(), durationMs: Date.now() - startedAt,
          })
        : item))
      setVoiceProgress((prev) => prev ? { ...prev, done: 1 } : prev)
    } catch (cause) {
      if (!signal.aborted) {
        failure = cause instanceof Error ? cause.message : String(cause)
        fail(failure)
      }
    } finally {
      base.addLog({
        operation: 's7-voice', provider: 'comfyui', model: workflowFile,
        durationMs: Date.now() - startedAt, inputChars: narration.length,
        outputChars: failure ? 0 : 1, status: failure ? 'error' : 'ok',
        error: failure || undefined,
      })
      base.setBusy(false)
      setVoiceProgress(null)
      setVoiceBusyKind(null)
    }
  }, [base, ttsWorkflows, submitAndPoll, fail, stopRequestedRef, setVoiceProgress, setVoiceBusyKind])

  return {
    renderVoice: (project: ComicProject, options: VoiceRenderOptions) =>
      void renderVoice(project, options),
  }
}

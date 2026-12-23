import { useCallback } from 'react'
import { imageUrl } from './comfyClient'
import { buildMuxGraph, uploadMediaFile } from './comfyMux'
import { extractVideos } from './comfyVideo'
import { patchJob } from './comicJobs'
import { newId, type ComicProject } from './comicStore'
import { appendVideo, latestVideo } from './comicVideos'
import { latestVoiceover } from './comicVoiceovers'
import { getVideoBlob } from './videoBlobStore'
import type { VoiceRun } from './useVoiceRun'
import type { ComfyApiGraph } from './comfyTypes'
import type { S4Base } from './comicRenderTypes'

function extOf(filename: string, fallback: string): string {
  const ext = filename.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '')
  return ext && ext.length <= 5 ? ext : fallback
}

/** Card 07 (part 2): mux the voiceover into the card-06 video (native nodes). */
export function useComicVoiceMux(base: S4Base, run: VoiceRun) {
  const {
    ttsWorkflows, submitAndPoll, fail, stopRequestedRef,
    setVoiceProgress, setVoiceBusyKind,
  } = run

  const muxVoiceover = useCallback(async (project: ComicProject) => {
    stopRequestedRef.current = false
    if (!ttsWorkflows.status) {
      fail('连接不到本机 ComfyUI，请先启动它并点击「刷新连接」。'); return
    }
    const page = project.pages.find((item) => item.status === 'approved')
    if (!page) return
    const baseVideo = latestVideo(project, page.id)
    if (!baseVideo) { fail('请先在第 06 卡生成视频，再合并配音。'); return }
    const voice = latestVoiceover(project, page.id)
    if (!voice) { fail('请先生成配音，再合并到视频。'); return }
    const videoRef = baseVideo.videos[0]
    const audioRef = voice.audios[0]
    const workflowFile = '配音合并（循环画面）'
    let graph: ComfyApiGraph
    try {
      const videoBlob = videoRef.blobKey
        ? await getVideoBlob(videoRef.blobKey)
        : await (await fetch(imageUrl(videoRef))).blob()
      if (!videoBlob) throw new Error('第 06 卡的视频读取失败（本地上传视频可能已丢失）。')
      const audioResponse = await fetch(imageUrl(audioRef))
      if (!audioResponse.ok) throw new Error(`配音文件读取失败 (${audioResponse.status})。`)
      const audioBlob = await audioResponse.blob()
      const videoName = await uploadMediaFile(
        videoBlob, `ai-factory-dub-video-${Date.now()}.${extOf(videoRef.filename, 'mp4')}`)
      const audioName = await uploadMediaFile(
        audioBlob, `ai-factory-dub-audio-${Date.now()}.${extOf(audioRef.filename, 'wav')}`)
      graph = buildMuxGraph(videoName, audioName)
    } catch (cause) {
      fail(cause instanceof Error ? cause.message : String(cause)); return
    }

    const signal = base.beginRun('s7-mux', 'comfyui', '合并配音到视频…', 'voice', {
      projectId: project.id, kind: 'comfy',
      detail: JSON.stringify({
        pageId: page.id, sourceImageId: baseVideo.sourceImageId,
        width: baseVideo.width, height: baseVideo.height,
        durationSec: baseVideo.durationSec, voiceoverId: voice.id,
      }),
      workflowName: workflowFile, promptText: voice.text,
    })
    setVoiceBusyKind('mux')
    let failure = ''
    let submittedId = ''
    const startedAt = Date.now()
    try {
      const videos = await submitAndPoll(graph, signal, extractVideos,
        '等待 ComfyUI 合并视频超时（10 分钟）', (promptId) => {
          submittedId = promptId
          if (base.activeJobId.current) {
            patchJob(base.activeJobId.current, { promptId, panelId: page.id, promptText: voice.text })
          }
        })
      if (signal.aborted) return
      if (!videos.length) throw new Error('合并已提交但没有返回视频文件。')
      base.update(base.projects.map((item) => item.id === project.id
        ? appendVideo(item, {
            id: newId(), pageId: page.id, sourceImageId: baseVideo.sourceImageId,
            promptId: submittedId, workflowName: workflowFile,
            prompt: `配音：${voice.text}`,
            width: baseVideo.width, height: baseVideo.height,
            durationSec: baseVideo.durationSec,
            videos, voiceoverId: voice.id,
            version: baseVideo.version + 1,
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
        operation: 's7-mux', provider: 'comfyui', model: workflowFile,
        durationMs: Date.now() - startedAt, inputChars: voice.text.length,
        outputChars: failure ? 0 : 1, status: failure ? 'error' : 'ok',
        error: failure || undefined,
      })
      base.setBusy(false)
      setVoiceProgress(null)
      setVoiceBusyKind(null)
    }
  }, [base, ttsWorkflows.status, submitAndPoll, fail, stopRequestedRef, setVoiceProgress, setVoiceBusyKind])

  return {
    muxVoiceover: (project: ComicProject) => void muxVoiceover(project),
  }
}

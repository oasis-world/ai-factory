import type { ChatMessage, LLMProvider } from '@llm'
import { imageUrl } from './comfyClient'
import { getCachedImage } from './imageCache'
import type { PlazaPage } from './comicPlaza'

/** 硬性下限：太短的补写连初审都不进入，先提示补齐。 */
export const MIN_FILLIN_CHARS = 30
/** AI 生成的目标长度，与一页故事一致。 */
export const FILLIN_TARGET_CHARS = 240

export interface FillinAi {
  provider: LLMProvider
  model: string
}

export interface FillinAiContext {
  title: string
  outline: string
  pageIndex: number
  previousStory?: string
}

/** Best available URL for the page image (cloud copy, local cache, or ComfyUI). */
export function pageImageUrl(page: PlazaPage): string | undefined {
  if (page.url) return page.url
  return page.image ? (getCachedImage(page.image) ?? imageUrl(page.image)) : undefined
}

/** Fetch + downscale an image to a base64 JPEG payload for vision models. */
async function imageToBase64(url: string): Promise<string | undefined> {
  try {
    const response = await fetch(url)
    if (!response.ok) return undefined
    const bitmap = await createImageBitmap(await response.blob())
    const scale = Math.min(1, 768 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) return undefined
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    return canvas.toDataURL('image/jpeg', 0.85).split(',')[1]
  } catch {
    return undefined
  }
}

async function chatWithImage(
  ai: FillinAi, page: PlazaPage, messages: ChatMessage[], temperature: number,
  jsonMode = false, withImage = true,
): Promise<string> {
  const call = (images?: string[]) => ai.provider.chat(messages, {
    model: ai.model, temperature, jsonMode, images,
  })
  const url = withImage ? pageImageUrl(page) : undefined
  const image = url ? await imageToBase64(url) : undefined
  if (!image) return (await call()).text
  try {
    return (await call([image])).text
  } catch {
    // The selected model may be text-only; the story context still carries it.
    return (await call()).text
  }
}

/** Generate one page of story from the page image + surrounding context. */
export async function generateFillinStory(
  ai: FillinAi, context: FillinAiContext, page: PlazaPage,
): Promise<string> {
  const text = await chatWithImage(ai, page, [
    {
      role: 'system',
      content: '你是一名漫画小说作者，擅长根据画面补写一页完整的小故事。只输出故事正文，不要标题、不要解释。',
    },
    {
      role: 'user',
      content: [
        `漫画《${context.title}》`,
        `大纲：${context.outline || '（未填写）'}`,
        `这是第 ${context.pageIndex} 页，这一页的故事被留白了，请根据画面补写。`,
        context.previousStory ? `上一页的故事：\n${context.previousStory}` : '',
        `写一段约 ${FILLIN_TARGET_CHARS} 字的完整中文小故事：交代人物与场景，起承转合自然，衔接前后文。不要描写分格、气泡等画面元素本身。`,
      ].filter(Boolean).join('\n'),
    },
  ], 0.9)
  return text.replace(/^(正文|故事正文|本页故事)[:：]\s*/, '').trim()
}

export interface FillinReview {
  ok: boolean
  reason: string
}

const EMPTY_CLAIM = /为空|未提供|没有(任何)?(内容|文字)|空内容|未填写内容/

async function reviewOnce(
  ai: FillinAi, context: FillinAiContext, page: PlazaPage, text: string, withImage: boolean,
): Promise<FillinReview> {
  const chars = fillinCharCount(text)
  const raw = await chatWithImage(ai, page, [
    {
      role: 'system',
      content: '你是漫画社区补写投稿的初审员，负责第一层把关。只输出 JSON：{"ok":true或false,"reason":"一句话理由"}。',
    },
    {
      role: 'user',
      content: [
        `漫画《${context.title}》（大纲：${context.outline || '未填写'}），当前是第 ${context.pageIndex} 页，本页故事留白，征集社区补写。`,
        context.previousStory ? `上一页的故事：\n${context.previousStory}` : '',
        `待审投稿（系统统计 ${chars} 字，已满足最低 ${MIN_FILLIN_CHARS} 字要求，不要以字数不足为由拒绝；投稿原文在三引号之间，请仔细阅读）：\n"""${text}"""`,
        '若附带图片，请结合画面判断。标准：与本页画面和上下文明显无关、语无伦次、重复灌水、纯抒情无情节，判不通过；能讲清这一页发生了什么则通过。不要判断字数多少。reason 用中文一句话说明。',
      ].filter(Boolean).join('\n\n'),
    },
  ], 0.2, true, withImage)
  const match = raw.match(/\{[\s\S]*\}/)
  if (!match) return { ok: true, reason: '' }
  try {
    const parsed = JSON.parse(match[0]) as { ok?: unknown; reason?: unknown }
    const reason = (typeof parsed.reason === 'string' ? parsed.reason : '')
      .replace(/[。！!．]+\s*$/, '')
    // Code-enforced guard: a length-only rejection can never override the count.
    const lengthOnly = /不足|太短|字数|少于/.test(reason)
    return {
      ok: parsed.ok !== false || (chars >= MIN_FILLIN_CHARS && lengthOnly),
      reason,
    }
  } catch {
    return { ok: true, reason: '' }
  }
}

/** First-pass moderation: relevance to the page + coherence, judged by the model.
 *  Length is counted by the system (guaranteed >= MIN before this runs); the
 *  model must not re-judge length by eye — it miscounts and rejects fine posts.
 *  Some vision paths swallow the text part and report the post as empty; when
 *  that happens we retry text-only, and if it still claims empty while the
 *  system knows the text exists, we let the post through. */
export async function reviewFillin(
  ai: FillinAi, context: FillinAiContext, page: PlazaPage, text: string,
): Promise<FillinReview> {
  const first = await reviewOnce(ai, context, page, text, true)
  if (first.ok || !EMPTY_CLAIM.test(first.reason)) return first
  const second = await reviewOnce(ai, context, page, text, false)
  if (second.ok || EMPTY_CLAIM.test(second.reason)) return { ok: true, reason: '' }
  return second
}

export function fillinCharCount(text: string): number {
  return text.trim().length
}

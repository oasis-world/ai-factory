import type { LLMProvider } from '@llm'
import type { StoryAnalysis, StoryPageData } from './storyTypes'

const SYSTEM_PROMPT = `你是资深内容编辑与短视频策划。用户会给你从网页抓取的标题、摘要、正文和图片说明列表。
请提炼内容，只输出一个 JSON 对象，不要输出 Markdown 或任何解释，格式如下：
{
  "title": "提炼后的标题，30 字以内",
  "summary": "150 字以内的内容概览",
  "narration": "500～900 字可直接朗读的中文旁白，内容详实、口语化、有画面感，分成 3～6 段",
  "keywords": ["3～6 个关键词"],
  "imageCaptions": ["按图片顺序，每张图一句简洁的中文画面说明"]
}
要求：忠于原文，尽量保留原文的重要信息、细节与观点，不编造事实；旁白适合配音朗读，避免书面化长句和特殊符号。若原文较短，旁白可相应缩短，不要为了凑字数而重复或编造。`

function toText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function parseAnalysis(raw: string, page: StoryPageData): StoryAnalysis {
  const cleaned = raw.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim()
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  const slice = start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned
  let data: Record<string, unknown>
  try {
    data = JSON.parse(slice) as Record<string, unknown>
  } catch {
    throw new Error('模型返回的内容不是有效 JSON，请重试或换一个模型。')
  }
  const keywords = Array.isArray(data.keywords)
    ? data.keywords.map(toText).filter(Boolean).slice(0, 8)
    : []
  const imageCaptions = Array.isArray(data.imageCaptions)
    ? data.imageCaptions.map(toText)
    : []
  const fallbackText = page.text.replace(/\s+/g, ' ').trim()
  return {
    title: toText(data.title) || page.title,
    summary: toText(data.summary) || page.description || fallbackText.slice(0, 120),
    narration: toText(data.narration) || fallbackText.slice(0, 800),
    keywords,
    imageCaptions,
  }
}

/** Local Ollama or cloud OpenCode: analyze the extracted page into story copy. */
export async function analyzeStoryPage(
  page: StoryPageData,
  provider: LLMProvider,
  model: string,
  signal?: AbortSignal,
): Promise<StoryAnalysis> {
  if (!model.trim()) throw new Error('请先选择本地或云端模型。')
  const payload = {
    url: page.url,
    title: page.title,
    description: page.description,
    text: page.text.slice(0, 9000),
    images: page.images.map((image, index) => ({
      index,
      alt: image.alt || '',
    })),
  }
  const result = await provider.chat(
    [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: JSON.stringify(payload) },
    ],
    { model, temperature: 0.45, maxTokens: 3072, jsonMode: true, signal },
  )
  return parseAnalysis(result.text, page)
}

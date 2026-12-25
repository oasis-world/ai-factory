import type { LLMProvider } from '@llm'
import { cleanArticleText, cleanSpokenNarration, isCompleteNarration } from './storyArticle'
import type { StoryAnalysis, StoryMode, StoryPageData } from './storyTypes'

const VIDEO_SYSTEM_PROMPT = `你是资深内容编辑与短视频策划。用户会给你从网页抓取的标题、摘要、正文和图片说明列表。
请提炼内容，只输出一个 JSON 对象，不要输出 Markdown 或任何解释，格式如下：
{
  "title": "提炼后的标题，30 字以内",
  "summary": "150 字以内的内容概览",
  "narration": "500～900 字可直接朗读的中文旁白，内容详实、口语化、有画面感，分成 3～6 段",
  "keywords": ["3～6 个关键词"],
  "imageCaptions": ["按图片顺序，每张图一句简洁的中文画面说明"]
}
朗读与清洗规则：
1. 忠于原文，完整保留正文的论点、事例、引文与结尾，不编造、不概括掉核心内容；若原文较短，旁白相应缩短，不要凑字数。
2. 不要念出独立编号的段落标题数字（如 01、02、一、二），只保留标题文字本身；例如「01 有钱不乱花」只输出「有钱不乱花」。
3. 自动剔除与文章核心内容无关的内容：网页/公众号界面文案、广告、图书与课程推广、关注/转发/在看/星标引导、作者简介、活动宣传、重复账号名、网址与乱码。
4. 只输出适合朗读的文字：去掉 Markdown 符号、括号备注和特殊符号，把生硬的换行整理成自然语句，适合配音一口气读下来。`

const BOOK_SYSTEM_PROMPT = `你是资深有声书编辑。用户会给你从网页抓取的标题、摘要、完整正文和图片说明列表。
请只输出一个 JSON 对象，不要输出 Markdown 或任何解释，格式如下：
{
  "title": "文章标题，30 字以内",
  "summary": "150 字以内的内容概览",
  "narration": "完整的可朗读旁白，逐段覆盖原文全部内容",
  "keywords": ["3～6 个关键词"],
  "imageCaptions": ["按图片顺序，每张图一句简洁的中文画面说明"]
}
关键要求：
1. narration 必须**完整保留正文的全部核心段落、引文、人物故事、论据和结尾**，只做轻微口语化顺句与标点整理，严禁概括、压缩、省略或跳段，也不要新增原文没有的内容；字数应与清洗后的正文相当。
2. 不要念出独立编号的段落标题数字（如 01、02、一、二），只保留标题文字本身；例如「01 有钱不乱花」只输出「有钱不乱花」，绝不读成「零一」。
3. 自动判断并剔除与文章核心内容无关的内容：网页/公众号界面文字、广告与图书课程推广、关注/转发/点赞/在看引导、作者简介、活动宣传、重复账号名、网址与乱码。
4. 只输出适合听众聆听的正文：去掉 Markdown 符号、括号备注、特殊符号，整理成自然的分段与停顿，不读任何编号或界面文字。`

function toText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function parseAnalysis(
  raw: string, page: StoryPageData, cleaned: string, mode: StoryMode,
): StoryAnalysis {
  const trimmed = raw.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim()
  const start = trimmed.indexOf('{')
  const end = trimmed.lastIndexOf('}')
  const slice = start >= 0 && end > start ? trimmed.slice(start, end + 1) : trimmed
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
  const fallbackText = cleaned || page.text.replace(/\s+/g, ' ').trim()
  const aiNarration = toText(data.narration)
  // 图文版是"读完整篇核心内容"：模型一旦压缩或截断，用清洗后的正文兜底。
  const chosen = mode === 'book' && !isCompleteNarration(aiNarration, fallbackText)
    ? fallbackText
    : (aiNarration || fallbackText.slice(0, 800))
  const narration = cleanSpokenNarration(chosen) || cleanSpokenNarration(fallbackText)
  return {
    title: toText(data.title) || page.title,
    summary: cleanSpokenNarration(toText(data.summary) || page.description || fallbackText.slice(0, 120)),
    narration,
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
  mode: StoryMode = 'video',
): Promise<StoryAnalysis> {
  if (!model.trim()) throw new Error('请先选择本地或云端模型。')
  const cleaned = cleanArticleText(page.text)
  const payload = {
    url: page.url,
    title: page.title,
    description: page.description,
    text: (cleaned || page.text).slice(0, 9000),
    mode,
    images: page.images.map((image, index) => ({
      index,
      alt: image.alt || '',
    })),
  }
  const result = await provider.chat(
    [
      { role: 'system', content: mode === 'book' ? BOOK_SYSTEM_PROMPT : VIDEO_SYSTEM_PROMPT },
      { role: 'user', content: JSON.stringify(payload) },
    ],
    {
      model,
      temperature: 0.45,
      maxTokens: mode === 'book' ? 6144 : 3072,
      jsonMode: true,
      signal,
    },
  )
  return parseAnalysis(result.text, page, cleaned, mode)
}

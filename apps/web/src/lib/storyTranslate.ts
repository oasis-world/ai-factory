import { stripReasoningBlocks, type LLMProvider } from '@llm'
import { languageOption, type VoiceLanguage } from './voiceLanguages'

const TRANSLATION_RULES: Record<VoiceLanguage, string> = {
  mandarin: '',
  'en-us': 'Translate into natural, spoken American English suitable for audiobook narration.',
  'en-gb': 'Translate into natural, spoken British English suitable for audiobook narration.',
  cantonese: '翻譯成地道香港粵語口語（繁體中文，自然使用「唔」「啲」「嘅」等粵語用字），適合粵語配音朗讀，不要改成普通話書面語。',
  ja: '自然な標準語の日本語の朗読文に翻訳してください。硬すぎず、音読しやすい表現にします。',
  ko: '자연스러운 한국어 표준어 낭독문으로 번역해 주세요. 읽기 편한 구어체를 사용합니다.',
}

const SYSTEM = `You are a professional audiobook translator. The user gives you a Chinese narration of a web article.
Rules:
- Faithfully translate the full text; never summarise, omit paragraphs, or add new content.
- Preserve the original paragraph breaks so the narration keeps its pacing.
- Use natural, spoken language that sounds good when read aloud by a TTS voice.
- Keep proper nouns and numbers accurate and consistent.
- Output ONLY the translated text: no title, no notes, no quotation marks, no Markdown, no explanation.
Apply this target-language rule:`

/** Translate Chinese narration into the target language before TTS synthesis. */
export async function translateNarration(
  text: string,
  language: VoiceLanguage,
  provider: LLMProvider,
  model: string,
  signal?: AbortSignal,
): Promise<string> {
  const clean = text.trim()
  if (!clean) throw new Error('请先输入要翻译的旁白文字。')
  if (language === 'mandarin') return clean
  const rule = TRANSLATION_RULES[language]
  if (!rule) return clean
  if (!model.trim()) throw new Error('请先选择本地或云端模型。')
  const result = await provider.chat(
    [
      { role: 'system', content: `${SYSTEM} ${rule} Target language: ${languageOption(language).label}.` },
      { role: 'user', content: clean },
    ],
    {
      model,
      temperature: 0.35,
      maxTokens: Math.min(8192, Math.max(2048, Math.ceil(clean.length * 3))),
      signal,
    },
  )
  const translated = stripReasoningBlocks(result.text)
    .replace(/^```(?:text|plaintext)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim()
  if (!translated) throw new Error(`${languageOption(language).label}翻译结果为空，请重试。`)
  return translated
}

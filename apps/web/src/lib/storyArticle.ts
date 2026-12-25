/**
 * WeChat / article-reader UI chrome and promotional footers that should never
 * be read aloud. Exact/phrase matching avoids touching real prose.
 */
const UI_LINE = /^(?:原创|在小说阅读器读本章|去阅读|在公众号小说中沉浸阅读|预览时标签不可点|不喜欢|知道了|取消|允许|视频|小程序|使用小程序|赞|推荐|分享|留言|收藏|听过|分析|Got\s*It|Scan\s*to\s*Follow|微信扫一扫.*|关注该公众号|关注我.*|品读更多好文.*|使用完整服务|轻点两下取消.*|参与共读.*|作者介绍：.*)$/i

/** Promotional / interaction CTAs unrelated to the article's core content. */
const PROMO_LINE = /(?:关注我|关注该公众号|扫码|长按识别|转发到|点个(?:赞|在看)|点亮|星标|参与共读|作者介绍[：:]|不妨读一读《|书里收录的都是|点击上方|后台回复|回复关键词|版权声明|免责声明|商务合作|投稿邮箱|领取资料|获取完整版)/i

const PUNCT_ONLY = /^[：:，,。.\s、；;！!？?·…]+$/
const HEADING_MARK = /^(?:0?\d{1,2}|[一二三四五六七八九十]{1,2}[、.．])$/
const NUMBERED_HEADING = /^\s*\d{1,2}\s*[、.．]?\s*(?=[\u4e00-\u9fff])/

function tidyLine(line: string): string {
  return line
    .replace(/\s+([：，。！？；、”）】“‘（【])/g, '$1')
    .replace(/([“‘（【])\s+/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

/** Remove visual numbering, UI chrome and promos; merge visual line breaks. */
export function cleanArticleText(raw: string): string {
  const all = raw.split(/\n+/).map(tidyLine).filter(Boolean)
  const freq = new Map<string, number>()
  for (const line of all) freq.set(line, (freq.get(line) ?? 0) + 1)
  const lines = all
    .map((line) => line.replace(NUMBERED_HEADING, ''))
    .filter((line) => {
      if (!line || PUNCT_ONLY.test(line) || UI_LINE.test(line) || PROMO_LINE.test(line)) return false
      if (HEADING_MARK.test(line)) return false
      if (/[，,。.\s]*(?:轻点两下取消|取消赞|取消推荐|使用小程序|关注该公众号)/.test(line)) return false
      // Short repeated lines are account names or share labels, not prose.
      return line.length > 16 || (freq.get(line) ?? 0) === 1
    })

  const paragraphs: string[] = []
  let buffer = ''
  for (const line of lines) {
    const normalized = /^(?:写在最后|写在前面|前言|结语|后记|尾声)$/.test(line) ? `${line}。` : line
    const startNew = !buffer || buffer.length >= 115
      || (/^[A-Za-z0-9]/.test(normalized) && /[。！？]$/.test(buffer))
    if (startNew) {
      if (buffer) paragraphs.push(buffer)
      buffer = normalized
    } else {
      const needsPause = !/[。！？；：，、,.!?;:”’]$/.test(buffer) && /^[《“‘]/.test(normalized)
      const joiner = needsPause ? '。'
        : (/[A-Za-z0-9]$/.test(buffer) && /^[A-Za-z0-9]/.test(normalized) ? ' ' : '')
      buffer += joiner + normalized
    }
  }
  if (buffer) paragraphs.push(buffer)
  return paragraphs.join('\n\n').trim()
}

/** Final spoken-text safeguard: strip visual numbering and CTAs from any narration. */
export function cleanSpokenNarration(text: string): string {
  return text.split(/\n+/)
    .map((line) => line.replace(NUMBERED_HEADING, '').trim())
    .filter((line) => line && !HEADING_MARK.test(line) && !PROMO_LINE.test(line))
    .join('\n\n')
}

/** True when the narration preserves essentially all of the cleaned article. */
export function isCompleteNarration(narration: string, cleaned: string): boolean {
  const weight = (value: string) => value.replace(/\s+/g, '').length
  const target = weight(cleaned)
  return target > 0 && weight(narration) >= target * 0.88
}

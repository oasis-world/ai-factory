import type { VoiceLanguage } from './voiceLanguages'

/** Short, vivid, language-matched names so a favourite timbre is easy to recall. */
export const VOICE_NAME_POOLS: Record<VoiceLanguage, readonly string[]> = {
  mandarin: [
    '清禾', '云舟', '晚舟', '月白', '青梧', '知夏', '南风', '素言',
    '砚清', '闻溪', '小满', '长风', '白露', '木棉', '予安', '听澜',
    '初霁', '鹿鸣', '晚星', '松言', '星野', '春山', '拾光', '望舒',
  ],
  'en-us': [
    'Nova', 'Sunny', 'Milo', 'Cleo', 'River', 'Echo', 'Arlo', 'June',
    'Scout', 'Hazel', 'Wren', 'Kai', 'Zara', 'Leo', 'Skye', 'Penny',
    'Jett', 'Sage', 'Lulu', 'Cody', 'Indi', 'Blaze', 'Olive', 'Finn',
  ],
  'en-gb': [
    'Iris', 'Arthur', 'Flora', 'Oliver', 'Clara', 'Theo', 'Rupert', 'Winnie',
    'Barnaby', 'Elowen', 'Finch', 'Pippa', 'Julian', 'Rowan', 'Beatrice', 'Alistair',
    'Agatha', 'Cedric', 'Nell', 'Fletcher', 'Ophelia', 'Hugo', 'Matilda', 'Silas',
  ],
  cantonese: [
    '阿晴', '阿朗', '阿霆', '阿乐', '阿珊', '阿敏', '细宝', '小满',
    '朗月', '星仔', '阿岚', '嘉晴', '乐言', '小柠', '嘉朗', '晴晴',
    '豆豆', '安仔', '阿源', '月儿', '阿熙', '小桐', '家轩', '可欣',
  ],
  ja: [
    'ひなた', 'さくら', 'あおい', 'ゆき', 'はる', 'みお', 'そら', 'あかり',
    'りく', 'のあ', 'はな', 'けんた', 'ゆう', 'みなと', 'こはる', 'すず',
    'あおと', 'ねね', 'ましろ', 'さち', 'つき', 'あやめ', 'たける', 'みずき',
  ],
  ko: [
    '하늘', '서연', '민준', '지우', '유나', '도윤', '수아', '시우',
    '아린', '해준', '소율', '주원', '나은', '한별', '다온', '지아',
    '윤서', '시온', '가은', '준서', '봄', '별빛', '서준', '소미',
  ],
}

/**
 * Pick an unused name from the language's pool, starting right after `current`
 * so tapping "换一个" always moves to a different, still memorable name.
 */
export function pickVoiceName(
  language: VoiceLanguage,
  usedTitles: readonly string[],
  current = '',
): string {
  const pool = VOICE_NAME_POOLS[language] ?? VOICE_NAME_POOLS.mandarin
  const used = new Set(usedTitles.map((title) => title.trim()))
  const start = current ? Math.max(0, pool.indexOf(current) + 1) : 0
  for (let step = 0; step < pool.length; step++) {
    const candidate = pool[(start + step) % pool.length]
    if (candidate !== current && !used.has(candidate)) return candidate
  }
  return current || pool[start % pool.length]
}

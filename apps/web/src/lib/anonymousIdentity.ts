/**
 * Every visitor posts under a stable anonymous identity derived from their
 * cloud user id: a poetic nickname plus a deterministic avatar hue, so the
 * same account always shows the same name/avatar without any profile table.
 */

const PREFIXES = [
  '云上', '雾岛', '星野', '深蓝', '夜航', '薄暮',
  '回声', '拾光', '月台', '纸船', '晚风', '晨雾',
]

const SUFFIXES = [
  '旅人', '鲸落', '猫头鹰', '守望者', '诗人', '灯塔',
  '访客', '行者', '听众', '岛民', '星尘', '信使',
]

export interface AnonymousIdentity {
  uid: string
  nickname: string
  /** Avatar hue 0-359 derived from the same uid. */
  hue: number
}

function hashOf(text: string): number {
  let hash = 5381
  for (let i = 0; i < text.length; i += 1) {
    hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0
  }
  return hash
}

export function identityFor(uid: string): AnonymousIdentity {
  const hash = hashOf(uid)
  const prefix = PREFIXES[hash % PREFIXES.length]
  const suffix = SUFFIXES[Math.floor(hash / 7) % SUFFIXES.length]
  const number = 1000 + (hash % 9000)
  return {
    uid,
    nickname: `${prefix}${suffix}·${number}`,
    hue: hash % 360,
  }
}

export function nicknameFor(uid: string): string {
  return identityFor(uid).nickname
}

export function hueFor(uid: string): number {
  return identityFor(uid).hue
}

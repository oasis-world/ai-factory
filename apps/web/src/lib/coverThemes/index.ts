import { CITY_THEMES } from './city'
import { LIFE_THEMES } from './life'
import { NATURE_THEMES } from './nature'
import { WEATHER_THEMES } from './weather'
import type { CoverTheme, CoverThemeCategory, CoverThemeGroup } from './types'

export type { CoverTheme, CoverThemeCategory, CoverThemeGroup } from './types'

export const COVER_THEME_GROUPS: CoverThemeGroup[] = [
  { id: 'all', label: '全部随机' },
  { id: 'nature', label: '自然风景' },
  { id: 'weather', label: '天气天象' },
  { id: 'city', label: '城市社会' },
  { id: 'life', label: '花草动物' },
]

export const COVER_THEMES: CoverTheme[] = [
  ...NATURE_THEMES, ...WEATHER_THEMES, ...CITY_THEMES, ...LIFE_THEMES,
]

const BY_CATEGORY: Record<CoverThemeCategory, CoverTheme[]> = {
  nature: NATURE_THEMES,
  weather: WEATHER_THEMES,
  city: CITY_THEMES,
  life: LIFE_THEMES,
}

/** Pick a random real-world scene, avoiding recently shown ones when possible. */
export function pickRandomCoverTheme(
  category: CoverThemeCategory | 'all' = 'all',
  recentIds: readonly string[] = [],
): CoverTheme {
  // Nature makes up a larger share of the pool since it is the most common request.
  const pool = category === 'all' && Math.random() < 0.4
    ? NATURE_THEMES
    : category === 'all' ? COVER_THEMES : BY_CATEGORY[category]
  const recent = new Set(recentIds)
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const pick = pool[Math.floor(Math.random() * pool.length)]
    if (pick && !recent.has(pick.id)) return pick
  }
  return pool[Math.floor(Math.random() * pool.length)] ?? NATURE_THEMES[0]
}

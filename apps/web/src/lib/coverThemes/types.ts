export type CoverThemeCategory = 'nature' | 'weather' | 'city' | 'life'

export interface CoverTheme {
  /** Short Chinese center word shown in the UI. */
  label: string
  /** Concrete English visual scene fed to text-to-image. */
  scene: string
  category: CoverThemeCategory
  /** Stable key, used to avoid immediate repeats. */
  id: string
}

export interface CoverThemeGroup {
  id: CoverThemeCategory | 'all'
  label: string
}

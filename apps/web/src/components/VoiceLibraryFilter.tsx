import { VOICE_LANGUAGES } from '../lib/voiceLanguages'
import type { VoiceLanguage } from '../lib/voiceLanguages'

export type VoiceFilter = VoiceLanguage | 'all'

interface Props {
  filter: VoiceFilter
  onChange: (filter: VoiceFilter) => void
  counts: Partial<Record<VoiceLanguage, number>>
  total: number
}

/** Filter the saved voice library by the language each timbre was made for. */
export function VoiceLibraryFilter({ filter, onChange, counts, total }: Props) {
  return (
    <div className="vs-lib-filter" role="group" aria-label="按语种筛选音色">
      <button
        type="button"
        className={`vs-lib-filter-pill${filter === 'all' ? ' is-active' : ''}`}
        onClick={() => onChange('all')}
      >
        全部 <em>{total}</em>
      </button>
      {VOICE_LANGUAGES.map((item) => (
        <button
          type="button"
          key={item.id}
          className={`vs-lib-filter-pill${filter === item.id ? ' is-active' : ''}`}
          onClick={() => onChange(item.id)}
        >
          {item.short} <em>{counts[item.id] ?? 0}</em>
        </button>
      ))}
    </div>
  )
}

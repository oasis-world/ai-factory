import { ANIMA_STYLE_PRESETS, resolveAnimaStyleId } from '@prompt-engine'
import type { ArtisticStyle } from '@prompt-types'
import '../styles/comic-style.css'

interface Props {
  value?: ArtisticStyle
  disabled?: boolean
  label?: string
  onChange: (style: ArtisticStyle) => void
}

/** Anima output style picker in card 04; card 05 renders the approved prompt as-is. */
export function ComicStyleField({
  value, disabled, label = '出图风格', onChange,
}: Props) {
  const current = resolveAnimaStyleId(value)

  return (
    <div className="comic-style-field">
      <label className="field-label comic-style-label">
        <span>{label}</span>
        <select
          aria-label={label}
          value={current}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value as ArtisticStyle)}
        >
          {ANIMA_STYLE_PRESETS.map((item) => (
            <option key={item.id} value={item.id}>{item.label}</option>
          ))}
        </select>
      </label>
    </div>
  )
}

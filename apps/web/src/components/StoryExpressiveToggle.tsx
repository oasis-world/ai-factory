interface Props {
  checked: boolean
  onChange: (value: boolean) => void
  disabled?: boolean
}

/** Opt-in switch for sentence-by-sentence emotion-aware narration. */
export function StoryExpressiveToggle({ checked, onChange, disabled }: Props) {
  return (
    <label className={`story-expressive-toggle${checked ? ' is-on' : ''}`}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="story-expressive-switch" aria-hidden="true" />
      <span className="story-expressive-copy">
        <strong>情感朗读</strong>
        <small>按每句内容调整语气、轻重缓急与停顿，长文拆段合成后拼成一条音频；效果取决于 TTS 工作流是否支持语气指令</small>
      </span>
    </label>
  )
}

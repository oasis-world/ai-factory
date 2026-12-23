interface Props {
  widthText: string
  heightText: string
  durationText: string
  bindRatio: boolean
  disabled: boolean
  onWidthChange: (text: string) => void
  onHeightChange: (text: string) => void
  onDurationChange: (text: string) => void
  onBindChange: (checked: boolean) => void
}

/** 06 card size/duration controls: free numbers, optionally ratio-bound. */
export function ComicVideoSettings({
  widthText, heightText, durationText, bindRatio, disabled,
  onWidthChange, onHeightChange, onDurationChange, onBindChange,
}: Props) {
  return (
    <div className="video-settings">
      <div className="video-settings-head">
        <span className="video-settings-title">分辨率与时长</span>
        <label className="video-bind-toggle">
          <input
            type="checkbox"
            checked={bindRatio}
            disabled={disabled}
            onChange={(event) => onBindChange(event.target.checked)}
          />
          绑定参考图比例
        </label>
      </div>
      <div className="video-settings-row">
        <label>
          宽
          <input
            type="number" min={8} step={8} inputMode="numeric"
            value={widthText} disabled={disabled}
            onChange={(event) => onWidthChange(event.target.value)}
          />
        </label>
        <span aria-hidden="true">×</span>
        <label>
          高
          <input
            type="number" min={8} step={8} inputMode="numeric"
            value={heightText} disabled={disabled}
            onChange={(event) => onHeightChange(event.target.value)}
          />
        </label>
        <label className="video-duration-label">
          时长
          <input
            type="number" min={1} step={1} inputMode="numeric"
            value={durationText} disabled={disabled}
            onChange={(event) => onDurationChange(event.target.value)}
          />
          秒
        </label>
      </div>
    </div>
  )
}

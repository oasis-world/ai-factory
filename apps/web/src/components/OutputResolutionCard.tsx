import {
  megapixelsOf, stepResolutionMegapixels, type OutputResolution,
} from '../lib/outputResolution'
import type { ResolutionActions } from '../lib/useOutputResolution'
import { AspectRatioPicker } from './AspectRatioPicker'
import { ResolutionNumberInput } from './ResolutionNumberInput'
import '../styles/comic-resolution.css'

interface Props {
  resolution: OutputResolution
  actions: ResolutionActions
}

function sizeChanged(next: OutputResolution, current: OutputResolution): boolean {
  return next.width !== current.width || next.height !== current.height
}

/** 05 card output-size control: ratio, megapixels stepper and linked width/height. */
export function OutputResolutionCard({ resolution, actions }: Props) {
  const megapixels = megapixelsOf(resolution.width, resolution.height)
  const step = 0.1
  const canStepDown = sizeChanged(stepResolutionMegapixels(resolution, -step), resolution)
  const canStepUp = sizeChanged(stepResolutionMegapixels(resolution, step), resolution)

  return (
    <section className="resolution-card" aria-label="输出分辨率">
      <div className="resolution-card-title">
        <span className="resolution-card-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
            <path d="M8 3v3M16 3v3M8 18v3M16 18v3M3 10h3M3 14h3M18 10h3M18 14h3" />
          </svg>
        </span>
        <strong>输出分辨率</strong>
      </div>

      <AspectRatioPicker value={resolution.aspectRatio} onChange={actions.setAspectRatio} />

      <div className="resolution-controls">
        <div className="resolution-field resolution-mp-field-group">
          <span className="resolution-field-label">像素规模</span>
          <div className="resolution-stepper" role="group" aria-label="像素规模">
            <button
              type="button"
              className="resolution-step-btn"
              aria-label="降低像素规模"
              title="降低 0.10 MP"
              disabled={!canStepDown}
              onClick={() => actions.stepMegapixels(-step)}
            >
              −
            </button>
            <span className="resolution-mp-field">
              <ResolutionNumberInput
                value={megapixels}
                format={(item) => item.toFixed(2)}
                inputMode="decimal"
                onCommit={actions.setMegapixels}
                ariaLabel="像素规模（MP）"
                className="resolution-mp-input"
              />
              <em>MP</em>
            </span>
            <button
              type="button"
              className="resolution-step-btn"
              aria-label="提高像素规模"
              title="提高 0.10 MP"
              disabled={!canStepUp}
              onClick={() => actions.stepMegapixels(step)}
            >
              +
            </button>
          </div>
        </div>

        <label className="resolution-field resolution-size-field">
          <span className="resolution-field-label">宽度</span>
          <span className="resolution-size-box">
            <ResolutionNumberInput
              value={resolution.width}
              onCommit={actions.setWidth}
              ariaLabel="输出宽度（像素）"
              className="resolution-size-input"
            />
            <em>px</em>
          </span>
        </label>
        <span className="resolution-size-x" aria-hidden="true">×</span>
        <label className="resolution-field resolution-size-field">
          <span className="resolution-field-label">高度</span>
          <span className="resolution-size-box">
            <ResolutionNumberInput
              value={resolution.height}
              onCommit={actions.setHeight}
              ariaLabel="输出高度（像素）"
              className="resolution-size-input"
            />
            <em>px</em>
          </span>
        </label>
      </div>
    </section>
  )
}

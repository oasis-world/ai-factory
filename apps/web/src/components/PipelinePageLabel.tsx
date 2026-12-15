import type { PageLabel } from './CardFocus'

interface Props {
  label: PageLabel
}

/** Comic name + page under a later card's title. The name ellipsizes in the
 *  middle; the page tail never shrinks away, and the full label stays in
 *  the tooltip. */
export function PipelinePageLabel({ label }: Props) {
  return (
    <span className="pipeline-page-label" title={`${label.title}${label.tail}`}>
      <span className="pipeline-page-label-title">{label.title}</span>{label.tail && (
        <span className="pipeline-page-label-tail">{label.tail}</span>
      )}
    </span>
  )
}

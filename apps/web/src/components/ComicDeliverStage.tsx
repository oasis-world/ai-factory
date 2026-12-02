import type { useComicS1 } from '../lib/useComicS1'
import { ComicDeliver } from './ComicDeliver'
import { PipelineCard } from './PipelineCard'

interface Props {
  s1: ReturnType<typeof useComicS1>
  cardId: string
  expanded: boolean
  onToggle: () => void
}

/** S5 stage card: compose the single page and export it as PDF / CBZ. */
export function ComicDeliverStage({ s1, cardId, expanded, onToggle }: Props) {
  const selected = s1.selected
  const usable = selected?.composed.filter((item) =>
    item.status === 'approved').length ?? 0
  return (
    <PipelineCard
      cardId={cardId}
      step={7}
      title="合成与导出本页"
      badge="S5"
      hint={`已通过 ${usable} 页 · 合成整页并导出 PDF / CBZ / PNG`}
      expanded={expanded}
      onToggle={onToggle}
    >
      <ComicDeliver
        project={selected}
        error={s1.errors.deliver ?? ''}
        busy={s1.busy}
        working={s1.working}
        onCompose={(pageId) => { if (selected) void s1.compose(selected, pageId) }}
        onApprove={(id) => { if (selected) s1.approve(selected.id, id) }}
        onExport={(format) => { if (selected) void s1.exportBook(selected, format) }}
      />
    </PipelineCard>
  )
}

import type { useComicS1 } from '../lib/useComicS1'
import { ComicRender } from './ComicRender'
import { PipelineCard } from './PipelineCard'

interface Props {
  s1: ReturnType<typeof useComicS1>
  cardId: string
  expanded: boolean
  onToggle: () => void
}

/** S4 stage card: ComfyUI setup, workflow selection and panel images. */
export function ComicRenderStage({ s1, cardId, expanded, onToggle }: Props) {
  const selected = s1.selected
  const approved = selected?.images.filter((image) => image.status === 'approved').length ?? 0
  const total = selected?.images.length ?? 0
  return (
    <PipelineCard
      cardId={cardId}
      step={7}
      title="逐格出图"
      badge="S4"
      hint={`已通过 ${approved}/${total} 张 · ComfyUI 工作流出图`}
      expanded={expanded}
      onToggle={onToggle}
    >
      <ComicRender
        project={selected}
        comfy={s1.comfy}
        busy={s1.busy}
        error={s1.errors.images ?? ''}
        errorPanelId={s1.errorPanelId}
        progress={s1.renderProgress}
        renderingId={s1.renderingId}
        operationLabel={s1.operationLabel}
        // Batch runs use the top bar; single-panel runs use the panel's own card.
        singleRender={s1.operation === 's4-regenerate'}
        showProgress={s1.busy && s1.operation === 's4-render'}
        onStop={s1.stop}
        onRenderAll={(force) => { if (selected) s1.renderAll(selected, force) }}
        onRenderPanel={(panelId) => { if (selected) s1.renderPanel(selected, panelId) }}
        onApproveImage={(imageId) => { if (selected) s1.approveImage(selected.id, imageId) }}
      />
    </PipelineCard>
  )
}

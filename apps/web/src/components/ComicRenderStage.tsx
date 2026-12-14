import type { useComicS1 } from '../lib/useComicS1'
import { ComicRender } from './ComicRender'
import { PipelineCard } from './PipelineCard'

interface Props {
  s1: ReturnType<typeof useComicS1>
  cardId: string
  expanded: boolean
  onToggle: () => void
  onStartNewPage: () => void
}

/** S4 card: whole-page comic generation plus the merged S5 export. */
export function ComicRenderStage({ s1, cardId, expanded, onToggle, onStartNewPage }: Props) {
  const selected = s1.selected
  const pageImages = selected?.images.filter((image) => image.scope === 'page') ?? []
  const approved = pageImages.filter((image) => image.status === 'approved').length
  return (
    <PipelineCard
      cardId={cardId}
      step={5}
      title="出图与导出"
      hint={`已通过 ${approved}/${pageImages.length} 页 · 固定正方形 · PDF / CBZ / PNG`}
      expanded={expanded}
      onToggle={onToggle}
    >
      <ComicRender
        project={selected}
        comfy={s1.comfy}
        busy={s1.busy}
        error={s1.errors.images ?? ''}
        progress={s1.renderProgress}
        rendering={s1.rendering}
        operationLabel={s1.operationLabel}
        workingExport={s1.working}
        exportError={s1.errors.export ?? ''}
        provider={s1.provider}
        onProviderChange={s1.selectProvider}
        onStop={s1.stopRender}
        onRenderPage={() => { if (selected) s1.renderPage(selected) }}
        onRenderPageCloud={() => { if (selected) s1.renderPageCloud(selected) }}
        onApproveImage={(imageId) => { if (selected) s1.approveImage(selected.id, imageId) }}
        onUploadLocal={(file) => { if (selected) s1.uploadLocalImage(selected, file) }}
        uploadingLocal={s1.uploadingLocal}
        onExport={(format) => { if (selected) void s1.exportBook(selected, format) }}
        onStartNewPage={onStartNewPage}
      />
    </PipelineCard>
  )
}

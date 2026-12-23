import type { useComicS1 } from '../lib/useComicS1'
import { useCardFocus } from './CardFocus'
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
  const focus = useCardFocus()
  const pageImages = selected?.images.filter((image) => image.scope === 'page') ?? []
  // A page can hold several candidates (formal + pending regenerates);
  // count distinct pages, not records.
  const candidatePages = new Set(pageImages.map((image) => image.panelId))
  const approved = new Set(pageImages
    .filter((image) => image.status === 'approved').map((image) => image.panelId)).size
  const approveImage = (imageId: string) => {
    if (!selected) return
    s1.approveImage(selected.id, imageId)
    // Shrunk view: after approving, reveal what follows at the page bottom.
    if (!focus.focusedId) {
      requestAnimationFrame(() => {
        window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' })
      })
    }
  }
  return (
    <PipelineCard
      cardId={cardId}
      step={5}
      title="生成漫画"
      hint={`已通过 ${approved}/${candidatePages.size} 页 · ${s1.resolution.width}×${s1.resolution.height} · PDF / CBZ / PNG`}
      expanded={expanded}
      onToggle={onToggle}
    >
      <ComicRender
        project={selected}
        comfy={s1.comfy}
        connector={s1.connector}
        busy={s1.busy}
        error={s1.errors.images ?? ''}
        progress={s1.renderProgress}
        rendering={s1.rendering}
        operationLabel={s1.operationLabel}
        workingExport={s1.working}
        exportError={s1.errors.export ?? ''}
        provider={s1.provider}
        resolution={s1.resolution}
        resolutionActions={s1.resolutionActions}
        connectorPolling={expanded || focus.focusedId === cardId}
        onProviderChange={s1.selectProvider}
        onStop={s1.stopRender}
        onRenderPage={() => { if (selected) s1.renderPage(selected) }}
        onRenderPageConnector={() => { if (selected) s1.renderPageConnector(selected) }}
        onApproveImage={approveImage}
        onUploadLocal={(file) => { if (selected) s1.uploadLocalImage(selected, file) }}
        uploadingLocal={s1.uploadingLocal}
        onExport={(format) => { if (selected) void s1.exportBook(selected, format) }}
        onStartNewPage={onStartNewPage}
      />
    </PipelineCard>
  )
}

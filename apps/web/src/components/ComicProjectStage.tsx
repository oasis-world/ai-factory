import type { useComicS1 } from '../lib/useComicS1'
import { ComicProjectPanel } from './ComicProjectPanel'
import { PipelineCard } from './PipelineCard'

interface Props {
  s1: ReturnType<typeof useComicS1>
  cardId: string
  expanded: boolean
  onToggle: () => void
}

/** First pipeline card: create or switch the comic project. */
export function ComicProjectStage({ s1, cardId, expanded, onToggle }: Props) {
  return (
    <PipelineCard
      cardId={cardId}
      step={1}
      title="漫画项目"
      hint="流水线起点 · 创建或选择项目"
      expanded={expanded}
      onToggle={onToggle}
    >
      <ComicProjectPanel
        projects={s1.projects}
        selectedId={s1.selected?.id ?? null}
        onSelect={s1.setSelectedId}
        onCreate={s1.createProject}
        onDelete={s1.deleteProject}
      />
    </PipelineCard>
  )
}

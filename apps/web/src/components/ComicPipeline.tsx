import { useState } from 'react'
import { useCardFocus } from './CardFocus'
import { useComicS1 } from '../lib/useComicS1'
import { ComicStoryEditor } from './ComicStoryEditor'
import { ComicProjectOverview } from './ComicProjectOverview'
import { ComicProjectStage } from './ComicProjectStage'
import { ComicPrompts } from './ComicPrompts'
import { ComicRenderStage } from './ComicRenderStage'
import { ComicVideoStage } from './ComicVideoStage'
import { ComicVoiceStage } from './ComicVoiceStage'
import { PipelineCard } from './PipelineCard'
import '../styles/manager.css'
import '../styles/manager-list.css'
import '../styles/prompt-studio.css'
import '../styles/comic-pipeline.css'
import '../styles/comic-card-focus.css'
import '../styles/comic-deliver.css'

interface Props {
  s1: ReturnType<typeof useComicS1>
  /** Cards revealed so far by the progressive flow. */
  visibleIds: readonly string[]
  onOpenEditor: () => void
  onStartNewPage: () => void
}

/** Cards appear one step at a time: project → overview → story → S2 → … */
export function ComicPipeline({ s1, visibleIds, onOpenEditor, onStartNewPage }: Props) {
  const focus = useCardFocus()
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const toggle = (id: string) => setCollapsed((prev) => ({ ...prev, [id]: !prev[id] }))
  const open = (id: string) => !collapsed[id]
  const visible = (id: string) => visibleIds.includes(id)
  const selected = s1.selected
  const storyReady = selected?.segments.some((item) => item.status === 'approved') ?? false
  const promptApproved = selected?.prompts.filter((prompt) => prompt.status === 'approved').length ?? 0
  const promptTotal = selected?.prompts.length ?? 0

  return (
    <div className={`comic-pipeline${focus.focusedId ? ' has-focused-card' : ''}`}>
      <ComicProjectStage
        s1={s1}
        cardId="project"
        expanded={open('project')}
        onToggle={() => toggle('project')}
      />

      {visible('overview') && selected && (
        <PipelineCard
          cardId="overview"
          step={2}
          title="漫画故事"
          expanded={open('overview')}
          onToggle={() => toggle('overview')}
        >
          <ComicProjectOverview
            project={selected}
            onOpenEditor={onOpenEditor}
            onStartNewPage={onStartNewPage}
            onReopenPage={(index) => s1.reopenPage(selected.id, index)}
            onResumeDraft={() => s1.resumeDraft(selected.id)}
            onUpdateProject={(patch) => s1.updateProject(selected.id, patch)}
          />
        </PipelineCard>
      )}

      {visible('story') && selected && (
        <PipelineCard
          cardId="story"
          step={3}
          title="本页故事"
          hint={`${storyReady ? '已通过' : '待审核'} · 约 240 字 · 一页 1 格`}
          expanded={open('story')}
          onToggle={() => toggle('story')}
        >
          <ComicStoryEditor
            key={`${selected.id}-${selected.pageIndex ?? 0}`}
            project={selected}
            busy={s1.busy}
            error={s1.errors.story ?? ''}
            runId={s1.runId}
            estimateMs={s1.estimateMs}
            operationLabel={s1.operationLabel}
            showProgress={s1.busy && (
              s1.operation === 's1-expand' || s1.operation === 's1-regenerate'
            )}
            onStop={s1.stop}
            activeSegmentId={s1.regeneratingId}
            onUpdate={s1.updateProject}
            onGenerate={(project) => void s1.generate(project)}
            onRegenerate={(project, id) => void s1.regenerateStory(project, id)}
            onApprove={(id, text) => s1.approveStory(selected.id, id, text)}
          />
        </PipelineCard>
      )}

      {/*
        TEMP: card 04 "分页分格" is hidden. Every page is now one single panel,
        and useComicS1.approveStory creates that page automatically when the
        story is approved. To restore manual pagination, bring back <ComicPages>
        here and re-add 'pages' to visibleIds in ComicCreator.tsx.
      */}

      {visible('prompts') && selected && (
        <PipelineCard
          cardId="prompts"
          step={4}
          title="提示词"
          hint={`已通过 ${promptApproved}/${promptTotal} 格 · 复用 Prompt Engine`}
          expanded={open('prompts')}
          onToggle={() => toggle('prompts')}
        >
          <ComicPrompts
            project={selected}
            style={selected.style}
            busy={s1.busy}
            error={s1.errors.prompts ?? ''}
            progress={s1.progress}
            runId={s1.runId}
            estimateMs={s1.estimateMs}
            operationLabel={s1.operationLabel}
            showProgress={s1.busy && (
              s1.operation === 's3-prompts' || s1.operation === 's3-regenerate'
            )}
            onStyleChange={(style) => s1.setStyle(selected.id, style, 'prompts')}
            onStop={s1.stop}
            onGenerate={s1.generatePrompts}
            onRegenerate={s1.regeneratePrompt}
            onApprove={(id) => s1.approvePrompt(selected.id, id)}
            onTranslate={(id) => s1.regenerateEnglishFromChinese(selected.id, id)}
            onEdit={(id, patch) => s1.editPrompt(selected.id, id, patch)}
          />
        </PipelineCard>
      )}

      {visible('images') && (
        <ComicRenderStage
          s1={s1}
          cardId="images"
          expanded={open('images')}
          onToggle={() => toggle('images')}
          onStartNewPage={onStartNewPage}
        />
      )}

      {visible('video') && selected && (
        <ComicVideoStage
          s1={s1}
          cardId="video"
          expanded={open('video')}
          onToggle={() => toggle('video')}
        />
      )}

      {visible('voice') && selected && (
        <ComicVoiceStage
          s1={s1}
          cardId="voice"
          expanded={open('voice')}
          onToggle={() => toggle('voice')}
        />
      )}
    </div>
  )
}

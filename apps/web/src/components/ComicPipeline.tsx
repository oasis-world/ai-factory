import { useState } from 'react'
import { useCardFocus } from './CardFocus'
import { useComicS1 } from '../lib/useComicS1'
import { ComicStoryEditor } from './ComicStoryEditor'
import { ComicPages } from './ComicPages'
import { ComicDeliverStage } from './ComicDeliverStage'
import { ComicProjectStage } from './ComicProjectStage'
import { ComicPrompts } from './ComicPrompts'
import { ComicProviderSettings } from './ComicProviderSettings'
import { ComicRenderStage } from './ComicRenderStage'
import { PipelineCard } from './PipelineCard'
import '../styles/manager.css'
import '../styles/manager-list.css'
import '../styles/prompt-studio.css'
import '../styles/comic-pipeline.css'
import '../styles/comic-card-focus.css'
import '../styles/comic-deliver.css'

/** Seven collapsible Comic Factory stages: one project makes exactly one page. */
export function ComicPipeline({ s1 }: { s1: ReturnType<typeof useComicS1> }) {
  const focus = useCardFocus()
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const toggle = (id: string) => setCollapsed((prev) => ({ ...prev, [id]: !prev[id] }))
  const open = (id: string) => !collapsed[id]
  const selected = s1.selected
  const storyReady = selected?.segments.some((item) => item.status === 'approved') ?? false
  const pageApproved = selected?.pages.filter((page) => page.status === 'approved').length ?? 0
  const pageTotal = selected?.pages.length ?? 0
  const promptApproved = selected?.prompts.filter((prompt) => prompt.status === 'approved').length ?? 0
  const promptTotal = selected?.prompts.length ?? 0
  const needProject = <p className="pipeline-placeholder">请先在第 1 步创建或选择一个漫画项目。</p>

  return (
    <div className={`comic-pipeline${focus.focusedId ? ' has-focused-card' : ''}`}>
      <ComicProjectStage
        s1={s1}
        cardId="project"
        expanded={open('project')}
        onToggle={() => toggle('project')}
      />

      <PipelineCard
        cardId="model"
        step={2}
        title="模型调用"
        hint="本地 Ollama / 云端 Gemma 4"
        expanded={open('model')}
        onToggle={() => toggle('model')}
      >
        <ComicProviderSettings
          kind={s1.providerKind}
          onKindChange={s1.setProviderKind}
          localModels={s1.localModels}
          localModel={s1.localModel}
          onLocalModelChange={s1.setLocalModel}
          onRefresh={s1.refreshModels}
          error={s1.providerError}
          cloud={s1.cloud}
          onCloudChange={s1.setCloud}
        />
      </PipelineCard>

      <PipelineCard
        cardId="story"
        step={3}
        title="本页故事"
        badge="S1"
        hint={`${storyReady ? '已通过' : '待审核'} · 约 240 字 · 一页 3～4 格`}
        expanded={open('story')}
        onToggle={() => toggle('story')}
      >
        {selected ? (
          <ComicStoryEditor
            key={selected.id}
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
            onApprove={(id) => s1.approveSegment(selected.id, id)}
            onEdit={(id, text) => s1.editSegment(selected.id, id, text)}
            onRemove={(id) => s1.removeSegment(selected.id, id)}
          />
        ) : needProject}
      </PipelineCard>

      <PipelineCard
        cardId="pages"
        step={4}
        title="分页分格"
        badge="S2"
        hint={`已通过 ${pageApproved}/${pageTotal} 页 · 人工审核门`}
        expanded={open('pages')}
        onToggle={() => toggle('pages')}
      >
        {selected ? (
          <ComicPages
            project={selected}
            busy={s1.busy}
            error={s1.errors.pages ?? ''}
            runId={s1.runId}
            estimateMs={s1.estimateMs}
            operationLabel={s1.operationLabel}
            showProgress={s1.busy && (
              s1.operation === 's2-paginate' || s1.operation === 's2-regenerate'
            )}
            onStop={s1.stop}
            onGenerate={s1.generatePages}
            onRegenerate={s1.regeneratePages}
            onApprove={(id) => s1.approvePage(selected.id, id)}
            onRemove={(id) => s1.removePage(selected.id, id)}
            onEditPanel={(pageId, panelId, patch) => s1.editPanel(selected.id, pageId, panelId, patch)}
            onSetLayout={(pageId, layout) => s1.setPageLayout(selected.id, pageId, layout)}
          />
        ) : needProject}
      </PipelineCard>

      <PipelineCard
        cardId="prompts"
        step={5}
        title="分镜提示词"
        badge="S3"
        hint={`已通过 ${promptApproved}/${promptTotal} 格 · 复用 Prompt Engine`}
        expanded={open('prompts')}
        onToggle={() => toggle('prompts')}
      >
        {selected ? (
          <ComicPrompts
            project={selected}
            busy={s1.busy}
            error={s1.errors.prompts ?? ''}
            progress={s1.progress}
            runId={s1.runId}
            estimateMs={s1.estimateMs}
            operationLabel={s1.operationLabel}
            showProgress={s1.busy && (
              s1.operation === 's3-prompts' || s1.operation === 's3-regenerate'
            )}
            onStop={s1.stop}
            onGenerate={s1.generatePrompts}
            onRegenerate={s1.regeneratePrompt}
            onApprove={(id) => s1.approvePrompt(selected.id, id)}
            onEdit={(id, patch) => s1.editPrompt(selected.id, id, patch)}
          />
        ) : needProject}
      </PipelineCard>

      <ComicRenderStage
        s1={s1}
        cardId="images"
        expanded={open('images')}
        onToggle={() => toggle('images')}
      />

      <ComicDeliverStage
        s1={s1}
        cardId="deliver"
        expanded={open('deliver')}
        onToggle={() => toggle('deliver')}
      />
    </div>
  )
}

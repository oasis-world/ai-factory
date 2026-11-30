import { useState } from 'react'
import { useCardFocus } from './CardFocus'
import { useComicS1 } from '../lib/useComicS1'
import { ComicOutlineEditor } from './ComicOutlineEditor'
import { ComicPages } from './ComicPages'
import { ComicProjectPanel } from './ComicProjectPanel'
import { ComicPrompts } from './ComicPrompts'
import { ComicProviderSettings } from './ComicProviderSettings'
import { ComicRenderStage } from './ComicRenderStage'
import { ComicSegments } from './ComicSegments'
import { PipelineCard } from './PipelineCard'
import '../styles/manager.css'
import '../styles/manager-list.css'
import '../styles/prompt-studio.css'
import '../styles/comic-pipeline.css'
import '../styles/comic-card-focus.css'

/** The seven collapsible Comic Factory stages, from project setup to S4 images. */
export function ComicPipeline({ s1 }: { s1: ReturnType<typeof useComicS1> }) {
  const focus = useCardFocus()
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const toggle = (id: string) => setCollapsed((prev) => ({ ...prev, [id]: !prev[id] }))
  const open = (id: string) => !collapsed[id]
  const selected = s1.selected
  const approved = selected?.segments.filter((s) => s.status === 'approved').length ?? 0
  const total = selected?.segments.length ?? 0
  const pageApproved = selected?.pages.filter((page) => page.status === 'approved').length ?? 0
  const pageTotal = selected?.pages.length ?? 0
  const promptApproved = selected?.prompts.filter((prompt) => prompt.status === 'approved').length ?? 0
  const promptTotal = selected?.prompts.length ?? 0
  const needProject = <p className="pipeline-placeholder">请先在第 1 步创建或选择一个漫画项目。</p>

  return (
    <div className={`comic-pipeline${focus.focusedId ? ' has-focused-card' : ''}`}>
      <PipelineCard
        cardId="project"
        step={1}
        title="漫画项目"
        hint="流水线起点 · 创建或选择项目"
        expanded={open('project')}
        onToggle={() => toggle('project')}
      >
        <ComicProjectPanel
          projects={s1.projects}
          selectedId={s1.selected?.id ?? null}
          onSelect={s1.setSelectedId}
          onCreate={s1.createProject}
          onDelete={s1.deleteProject}
        />
      </PipelineCard>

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
        cardId="outline"
        step={3}
        title="故事大纲"
        hint="中文大纲 → 中文正文（可润色）"
        expanded={open('outline')}
        onToggle={() => toggle('outline')}
      >
        {selected ? (
          <ComicOutlineEditor
            key={`${selected.id}:${selected.outline.slice(0, 24)}:${selected.outline.length}`}
            project={selected}
            busy={s1.busy}
            error={s1.errors.outline ?? ''}
            runId={s1.runId}
            estimateMs={s1.estimateMs}
            operationLabel={s1.operationLabel}
            showProgress={s1.busy && (
              s1.operation === 'outline-polish' || s1.operation === 's1-expand'
            )}
            onStop={s1.stop}
            onUpdate={s1.updateProject}
            onPolish={s1.polishOutline}
            onGenerate={s1.generate}
          />
        ) : needProject}
      </PipelineCard>

      <PipelineCard
        cardId="segments"
        step={4}
        title="正文"
        badge="S1"
        hint={`已通过 ${approved}/${total} 段 · 点击段落标题可展开/收起`}
        expanded={open('segments')}
        onToggle={() => toggle('segments')}
      >
        {selected ? (
          <ComicSegments
            project={selected}
            busy={s1.busy}
            error={s1.errors.segments ?? ''}
            runId={s1.runId}
            estimateMs={s1.estimateMs}
            operationLabel={s1.operationLabel}
            showProgress={s1.busy && s1.operation === 's1-regenerate'}
            onStop={s1.stop}
            activeSegmentId={s1.regeneratingId}
            onApprove={(id) => s1.approveSegment(selected.id, id)}
            onEdit={(id, text) => s1.editSegment(selected.id, id, text)}
            onRegenerate={(id) => void s1.regenerateSegment(selected, id)}
            onRemove={(id) => s1.removeSegment(selected.id, id)}
          />
        ) : needProject}
      </PipelineCard>

      <PipelineCard
        cardId="pages"
        step={5}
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
        step={6}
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
    </div>
  )
}

import { useState } from 'react'
import { Icon } from '../components/Icon'
import { ComicLogPanel } from '../components/ComicLogPanel'
import { ComicOutlineEditor } from '../components/ComicOutlineEditor'
import { ComicPages } from '../components/ComicPages'
import { ComicProjectPanel } from '../components/ComicProjectPanel'
import { ComicProviderSettings } from '../components/ComicProviderSettings'
import { ComicSegments } from '../components/ComicSegments'
import { PipelineCard } from '../components/PipelineCard'
import { RouteLink } from '../components/RouteLink'
import { useComicS1 } from '../lib/useComicS1'
import '../styles/manager.css'
import '../styles/manager-list.css'
import '../styles/prompt-studio.css'
import '../styles/comic.css'
import '../styles/comic-pipeline.css'

export default function ComicPage() {
  const s1 = useComicS1()
  const [showLogs, setShowLogs] = useState(false)
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const toggle = (id: string) => setCollapsed((prev) => ({ ...prev, [id]: !prev[id] }))
  const open = (id: string) => !collapsed[id]

  const selected = s1.selected
  const approved = selected?.segments.filter((s) => s.status === 'approved').length ?? 0
  const total = selected?.segments.length ?? 0
  const pageApproved = selected?.pages.filter((page) => page.status === 'approved').length ?? 0
  const pageTotal = selected?.pages.length ?? 0
  const needProject = <p className="pipeline-placeholder">请先在第 1 步创建或选择一个漫画项目。</p>

  return (
    <main className="page-shell comic-shell">
      <header className="page-head">
        <div>
          <RouteLink className="back-link" to="/">
            <Icon name="back" size={16} /> 返回首页
          </RouteLink>
          <div className="page-kicker">Comic Factory · S1</div>
          <h1 className="page-title">漫画工坊 · 故事正文</h1>
          <p className="page-subtitle">
            中文大纲 → 中文小说正文。本地 Ollama 与云端 Gemma 4 共用同一个 S1 引擎，
            每段正文可编辑、审核、重新生成。
          </p>
        </div>
        <div className="comic-head-actions">
          <span className="hero-badge">S1 · 本地优先</span>
          <button type="button" className="btn small ghost" onClick={() => setShowLogs(true)}>
            查看调用日志
          </button>
        </div>
      </header>

      <div className="comic-pipeline">
        <PipelineCard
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
      </div>

      <p className="pipeline-next">
        后续阶段：S3 分镜提示词 → S4 逐格出图 → S5 分页合成 → S6 整册导出（开发中）
      </p>

      {showLogs && (
        <ComicLogPanel logs={s1.logs} onClear={s1.clearLogs} onClose={() => setShowLogs(false)} />
      )}
    </main>
  )
}

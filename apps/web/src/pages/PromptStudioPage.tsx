import { Icon } from '../components/Icon'
import { RouteLink } from '../components/RouteLink'
import { PromptPreview } from '../components/PromptPreview'
import { PromptStudioForm } from '../components/PromptStudioForm'
import { usePromptStudio } from '../lib/usePromptStudio'
import '../styles/prompt-studio.css'

export default function PromptStudioPage() {
  const studio = usePromptStudio()

  return (
    <main className="page-shell studio-shell">
      <header className="page-head">
        <div>
          <RouteLink className="back-link" to="/">
            <Icon name="back" size={16} /> 返回首页
          </RouteLink>
          <div className="page-kicker">Prompt Studio · Prompt Engine</div>
          <h1 className="page-title">提示词工作室</h1>
          <p className="page-subtitle">
            中文创意 → 艺术风格 → 结构化英文 Prompt。底层由本地 Ollama / Qwen3 驱动，
            可无缝替换为云端 LLM。
          </p>
        </div>
        <span className="hero-badge">本地推理</span>
      </header>

      <div className="studio-grid">
        <PromptStudioForm
          models={studio.models}
          model={studio.model}
          status={studio.status}
          error={studio.error}
          onModelChange={studio.setModel}
          onRefreshModels={studio.refreshModels}
          onGenerate={studio.generate}
        />
        <PromptPreview
          status={studio.status}
          result={studio.result}
          error={studio.error}
          onUpdateField={studio.updateField}
          onUpdateDetails={studio.updateDetails}
          onRecompose={studio.recompose}
        />
      </div>
    </main>
  )
}

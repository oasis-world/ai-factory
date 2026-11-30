import { RenderSection } from './RenderSection'
import type { ComfyWorkflows } from '../lib/useComfyWorkflows'
import '../styles/comic-render.css'

/** S4 setup: ComfyUI connection and installed workflow selection. */
export function ComicRenderSetup({ comfy }: { comfy: ComfyWorkflows }) {
  const folders = new Map<string, typeof comfy.workflows>()
  comfy.workflows.forEach((item) => {
    const list = folders.get(item.folder) ?? []
    list.push(item)
    folders.set(item.folder, list)
  })

  return (
    <>
      <RenderSection title="① ComfyUI 连接" hint="本机 127.0.0.1:8188">
        <div className="render-status">
          <span className={`render-dot${comfy.status ? ' online' : ''}`} />
          <div className="render-status-info">
            <strong>{comfy.status ? '已连接' : '未连接'}</strong>
            <p>{comfy.status
              ? `ComfyUI ${comfy.status.version} · ${comfy.status.device}`
              : '启动本机 ComfyUI 后点击刷新连接。'}</p>
          </div>
          <button type="button" className="btn small ghost" disabled={comfy.loading} onClick={() => void comfy.refresh()}>
            {comfy.loading ? '连接中…' : '刷新连接'}
          </button>
        </div>
        {comfy.error && <p className="comic-error-inline">{comfy.error}</p>}
      </RenderSection>

      <RenderSection title="② 工作流库" hint={`已发现 ${comfy.workflows.length} 个工作流`}>
        <label className="field-label render-field">
          选择出图工作流
          <select
            value={comfy.selectedPath}
            disabled={comfy.loading}
            onChange={(event) => void comfy.selectWorkflow(event.target.value)}
          >
            <option value="">— 请选择 —</option>
            {[...folders].map(([folder, items]) => (
              <optgroup key={folder} label={folder}>
                {items.map((item) => (
                  <option key={item.path} value={item.path}>{item.name}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        {comfy.graph && (
          <p className="render-meta">
            已载入 {comfy.graph.nodeCount} 个节点 · 已自动选好提示词输入
          </p>
        )}
      </RenderSection>
    </>
  )
}

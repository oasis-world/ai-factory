import { RenderSection } from './RenderSection'
import type { ComfyWorkflows } from '../lib/useComfyWorkflows'
import '../styles/comic-render.css'

/** S4 setup: connection plus a testing-only workflow picker. */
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

      <RenderSection title="② 工作流库（测试用）" hint={`已发现 ${comfy.workflows.length} 个工作流`}>
        <label className="field-label render-field">
          选择出图工作流
          <select
            value={comfy.selectedPath}
            disabled={comfy.loading}
            onChange={(event) => void comfy.selectWorkflow(event.target.value)}
          >
            <option value="">— 留空：按画面风格自动匹配 —</option>
            {[...folders].map(([folder, items]) => (
              <optgroup key={folder} label={folder}>
                {items.map((item) => (
                  <option key={item.path} value={item.path}>{item.name}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <p className="render-meta">
          <em>此处仅供测试：手动选择工作流后，出图会临时改用所选工作流；留空时仍按 06 卡片的画面风格自动匹配对应工作流。尺寸统一固定为 1024×1024。</em>
        </p>
      </RenderSection>
    </>
  )
}

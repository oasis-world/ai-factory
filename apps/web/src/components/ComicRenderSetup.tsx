import { useEffect, useState } from 'react'
import { routerConfigured } from '../lib/comfyRouterClient'
import type { RenderProvider } from '../lib/imageProviders'
import type { ComfyWorkflows } from '../lib/useComfyWorkflows'
import { RenderSection } from './RenderSection'
import '../styles/comic-render.css'

/** S4 setup: generation provider, local connection and a testing workflow picker. */
export function ComicRenderSetup({ comfy, provider, onProviderChange }: {
  comfy: ComfyWorkflows
  provider: RenderProvider
  onProviderChange: (next: RenderProvider) => void
}) {
  const [routerReady, setRouterReady] = useState(false)
  useEffect(() => { void routerConfigured().then(setRouterReady) }, [])

  const folders = new Map<string, typeof comfy.workflows>()
  comfy.workflows.forEach((item) => {
    const list = folders.get(item.folder) ?? []
    list.push(item)
    folders.set(item.folder, list)
  })

  return (
    <>
      <RenderSection title="① 生成方式" hint="本地工作流 / Comfy Router 云端">
        <div className="render-provider-switch">
          <button
            type="button"
            className={provider === 'local' ? 'is-active' : ''}
            onClick={() => onProviderChange('local')}
          >
            本地 ComfyUI
          </button>
          <button
            type="button"
            className={provider === 'router' ? 'is-active' : ''}
            onClick={() => onProviderChange('router')}
          >
            Comfy Router 云端
          </button>
        </div>
        <p className="render-meta">
          {provider === 'local'
            ? '使用本机 ComfyUI 工作流出图。'
            : `云端模型：Kling Image 4.0 · ${routerReady
              ? '服务端已配置 API Key'
              : '服务端未配置 COMFY_API_KEY，请在 .env.local 中设置后重启。'}`}
        </p>
      </RenderSection>

      <RenderSection
        title="② ComfyUI 连接"
        hint={provider === 'router' ? '使用云端时可忽略' : '本机 127.0.0.1:8188'}
      >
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

      <RenderSection title="③ 工作流库（测试用）" hint={`已发现 ${comfy.workflows.length} 个工作流`}>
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
          <em>此处仅供测试：手动选择工作流后，出图会临时改用所选工作流；留空时仍按默认风格自动匹配对应工作流。整页出图固定为 1024×1024。</em>
        </p>
      </RenderSection>
    </>
  )
}

import { useEffect, useState, type ReactNode } from 'react'
import type { useComicS1 } from '../lib/useComicS1'
import { ComicProviderSettings } from './ComicProviderSettings'
import { Icon } from './Icon'
import { ModelPickerContext, useModelPicker } from './modelPickerContext'
import '../styles/comic-flow.css'

/** Hosts the model settings modal once, shared by every pipeline card. */
export function ModelPickerProvider({
  s1, children,
}: { s1: ReturnType<typeof useComicS1>; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  const label = s1.providerKind === 'cloud'
    ? (s1.cloud.model || 'Hy4 flash')
    : (s1.localModel || 'qwen4:35b')

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') close() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <ModelPickerContext.Provider value={{ open: () => setOpen(true), label }}>
      {children}
      {open && (
        <div className="comic-modal" role="presentation" onClick={close}>
          <section
            className="panel model-modal"
            role="dialog"
            aria-label="模型调用"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="preview-head">
              <div>
                <h2 className="panel-title">模型调用</h2>
                <p className="panel-hint">本地 Ollama / 云端 OpenCode · 当前 {label}</p>
              </div>
              <button type="button" className="btn small ghost" onClick={close}>关闭</button>
            </div>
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
              serverCloud={s1.serverCloud}
              autoSwitched={s1.autoSwitched}
            />
            <div className="model-modal-footer">
              <button type="button" className="btn" onClick={close}>完成</button>
            </div>
          </section>
        </div>
      )}
    </ModelPickerContext.Provider>
  )
}

/** Small button shown in each stage: opens the shared model settings modal. */
export function ModelChip() {
  const { open, label } = useModelPicker()
  return (
    <button type="button" className="model-chip" onClick={open} title="选择模型">
      <Icon name="engine" size={14} /> 模型：{label}
    </button>
  )
}

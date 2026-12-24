import { useRef, useState } from 'react'
import type { DragEvent } from 'react'
import { claimAudioPlayback } from '../lib/audioPlayback'
import { Icon } from './Icon'
import { ConfirmPopover } from './ConfirmPopover'
import { useConfirmPopover } from '../lib/useConfirmPopover'
import type { StudioReference } from '../lib/voiceStudio'

interface Props {
  reference: StudioReference | null
  onPick: (file: File) => void
  onClear: () => void
  disabled?: boolean
}

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function isAudio(file: File): boolean {
  return file.type.startsWith('audio/') || /\.(wav|mp3|flac|ogg|m4a|webm|aac)$/i.test(file.name)
}

/** Upload / drop a reference clip for voice cloning, with inline playback. */
export function VoiceReferenceInput({ reference, onPick, onClear, disabled }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const { confirm, toggle, close } = useConfirmPopover()

  const choose = (file: File | undefined) => {
    if (!file || disabled || !isAudio(file)) return
    onPick(file)
  }

  const openPicker = () => {
    if (!disabled) inputRef.current?.click()
  }

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setOver(false)
    choose(event.dataTransfer.files?.[0])
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="audio/*,.wav,.mp3,.flac,.ogg,.m4a,.webm"
        hidden
        aria-hidden="true"
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          choose(file)
        }}
      />
      {reference ? (
        <div className="vs-ref-card">
          <div className="vs-ref-head">
            <span className="vs-ref-icon"><Icon name="wave" size={17} /></span>
            <div className="vs-ref-meta">
              <strong title={reference.file.name}>{reference.file.name}</strong>
              <span>{formatSize(reference.file.size)} · 参考音频</span>
            </div>
            <button
              type="button"
              className="vs-text-btn"
              disabled={disabled}
              onClick={openPicker}
            >
              更换
            </button>
            <button
              type="button"
              className={`vs-icon-btn confirm-trigger${confirm ? ' is-open' : ''}`}
              aria-label="移除参考音频"
              title="移除参考音频"
              aria-haspopup="dialog"
              aria-expanded={!!confirm}
              disabled={disabled}
              onClick={(event) => toggle(event, 'reference')}
            >
              <Icon name="trash" size={15} />
            </button>
          </div>
          <audio
            controls
            preload="metadata"
            src={reference.url}
            onPlay={(event) => claimAudioPlayback(event.currentTarget)}
          />
        </div>
      ) : (
        <div
          className={`vs-drop${over ? ' is-over' : ''}${disabled ? ' is-disabled' : ''}`}
          onDragOver={(event) => { event.preventDefault(); setOver(true) }}
          onDragLeave={() => setOver(false)}
          onDrop={onDrop}
        >
          <span className="vs-drop-icon"><Icon name="voice" size={20} /></span>
          <strong>上传一段参考音频</strong>
          <p>3–15 秒清晰人声 · 支持 wav / mp3 / m4a / flac</p>
          <button
            type="button"
            className="btn small ghost"
            disabled={disabled}
            onClick={openPicker}
          >
            选择音频文件
          </button>
        </div>
      )}
      <ConfirmPopover
        state={confirm}
        message="移除这段参考音频？"
        confirmLabel="移除"
        onCancel={close}
        onConfirm={() => { close(); onClear() }}
      />
    </>
  )
}

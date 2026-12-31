import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { coverUrl } from '../lib/storyCoverVariant'
import { buildStoryShareUrl, storyShareText } from '../lib/storyShare'
import type { StoryFeedBook } from '../lib/storyFeedTypes'
import { Icon } from './Icon'

interface Props {
  book: StoryFeedBook
  versionId?: string
  onClose: () => void
}

/** Share one storybook to WeChat (QR / copy link) or any app via Web Share. */
export function StoryShareSheet({ book, versionId, onClose }: Props) {
  const [qr, setQr] = useState('')
  const [copied, setCopied] = useState(false)
  const [note, setNote] = useState('')
  const url = buildStoryShareUrl(book.id, versionId || undefined)
  const title = `《${book.title}》有声故事书`
  const canNativeShare = typeof navigator.share === 'function'
  const cover = book.cover ? coverUrl(book.cover) : ''

  useEffect(() => {
    let alive = true
    void QRCode.toDataURL(url, {
      width: 180, margin: 1, errorCorrectionLevel: 'M',
      color: { dark: '#0c1614', light: '#ffffff' },
    }).then((src) => { if (alive) setQr(src) }).catch(() => { /* QR optional */ })
    return () => { alive = false }
  }, [url])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      const input = document.querySelector<HTMLInputElement>('.sf-share-url')
      if (input) {
        input.select()
        document.execCommand('copy')
      }
    }
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2500)
  }

  const nativeShare = async () => {
    try {
      await navigator.share({ title, text: storyShareText(book), url })
      onClose()
    } catch (cause) {
      if (cause instanceof Error && cause.name !== 'AbortError') setNote('系统分享不可用，请复制链接或扫码分享。')
    }
  }

  return (
    <div className="sf-share-mask" onClick={onClose}>
      <div
        className="sf-share-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="分享有声故事书"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="sf-share-head">
          <strong>分享这本书</strong>
          <button type="button" className="sf-share-close" aria-label="关闭分享" onClick={onClose}>
            <Icon name="close" size={16} />
          </button>
        </div>
        <div className="sf-share-book">
          {cover ? <img src={cover} alt="" /> : <span className="sf-share-cover-empty"><Icon name="book" size={22} /></span>}
          <div>
            <strong>{book.title}</strong>
            <small>打开链接即可直接听这本书</small>
          </div>
        </div>
        {qr && (
          <div className="sf-share-qr">
            <img src={qr} alt="分享二维码" />
            <p>微信「扫一扫」打开，或长按保存二维码转发给朋友</p>
          </div>
        )}
        <div className="sf-share-url-row">
          <input className="sf-share-url" readOnly value={url} aria-label="分享链接" onFocus={(e) => e.currentTarget.select()} />
          <button type="button" className="sf-share-copy" onClick={() => void copyLink()}>
            {copied ? '已复制' : '复制链接'}
          </button>
        </div>
        <p className="sf-share-hint">分享到微信：复制上方链接发到聊天或文件传输助手，朋友点开就能直接听；在微信内打开后也可右上角转发。分享前请确认这本书已在 03 卡「上传云端」。</p>
        {canNativeShare && (
          <button type="button" className="sf-share-native" onClick={() => void nativeShare()}>
            <Icon name="share" size={16} /> 用系统分享
          </button>
        )}
        {note && <p className="sf-share-note" role="status">{note}</p>}
      </div>
    </div>
  )
}

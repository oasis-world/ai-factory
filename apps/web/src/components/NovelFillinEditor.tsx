import { useState } from 'react'
import type { PlazaComic, PlazaPage } from '../lib/comicPlaza'
import {
  fillinCharCount, generateFillinStory, MIN_FILLIN_CHARS, reviewFillin,
  type FillinAi,
} from '../lib/novelFillinAi'

interface Props {
  comic: PlazaComic
  page: PlazaPage
  ai: FillinAi | null
  published: boolean
  previousStory?: string
  initialText: string
  onSave: (text: string) => Promise<string | null>
  onCancel: () => void
}

/** 写补写：可让模型看着画面生成，也可自己写；提交社区前过字数与模型两道关。 */
export function NovelFillinEditor({
  comic, page, ai, published, previousStory, initialText, onSave, onCancel,
}: Props) {
  const [text, setText] = useState(initialText)
  const [submitting, setSubmitting] = useState(false)
  const [reviewing, setReviewing] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState('')
  const chars = fillinCharCount(text)
  const aiContext = {
    title: comic.title, outline: comic.outline,
    pageIndex: page.index, previousStory,
  }

  const generate = async () => {
    if (!ai) {
      setError('还没有可用的模型：请先在「漫画创作」里选好本地或云端模型。')
      return
    }
    setGenerating(true)
    setError('')
    try {
      setText(await generateFillinStory(ai, aiContext, page))
    } catch (cause) {
      setError(`AI 生成失败：${cause instanceof Error ? cause.message : String(cause)}。也可以自己写，或换一个模型再试。`)
    } finally {
      setGenerating(false)
    }
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = text.trim()
    setError('')
    // 第一道关（硬性）：太短的稿子不进入模型审核，直接提示补齐。
    if (published && chars < MIN_FILLIN_CHARS) {
      setError(`至少写满 ${MIN_FILLIN_CHARS} 字再投稿（当前 ${chars} 字），或点「AI 帮我写」。`)
      return
    }
    setSubmitting(true)
    try {
      // 第二道关：模型初审相关性与通顺度；模型暂时不可用时放行，投票仍是第二层。
      if (published && ai) {
        setReviewing(true)
        try {
          const review = await reviewFillin(ai, aiContext, page, trimmed)
          if (!review.ok) {
            setError(`AI 初审未通过：${review.reason || '内容与这一页的画面或上下文不够相关'}。请修改后再提交，或点「AI 帮我写」按画面重写。`)
            return
          }
        } catch { /* 审核调用失败不拦截投稿 */ } finally {
          setReviewing(false)
        }
      }
      const message = await onSave(text)
      if (message) setError(message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className="novel-editor" onSubmit={(event) => void submit(event)}>
      <textarea
        id={`novel-draft-${page.index}`}
        rows={6}
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="故事内容"
        autoFocus
      />
      {error && <p className="novel-editor-error">{error}</p>}
      <div className="novel-editor-actions">
        <button
          type="button" className="btn small ghost"
          disabled={!ai || generating || submitting}
          title={ai ? `使用 ${ai.model} 看着画面生成` : '请先在漫画创作里选择模型'}
          onClick={() => void generate()}
        >
          {generating ? '生成中…' : 'AI 帮我写'}
        </button>
        <button type="submit" className="novel-write-btn" disabled={!text.trim() || submitting || generating}>
          {reviewing ? 'AI 审核中…' : submitting ? '提交中…' : published ? '提交到社区' : '保存草稿'}
        </button>
        <button type="button" className="btn small ghost novel-cancel-btn" onClick={onCancel}>取消</button>
      </div>
    </form>
  )
}

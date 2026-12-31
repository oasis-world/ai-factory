import { useCallback, useEffect, useRef, useState } from 'react'
import type { LLMProvider } from '@llm'
import { cleanArticleText, cleanSpokenNarration, isCompleteNarration } from './storyArticle'
import { analyzeStoryPage } from './storyAnalyze'
import { fetchStoryPage, findBrokenImageIds } from './storyPage'
import { clearStageJob, loadStageJob, saveStageJob } from './storyStageJobs'
import type { StoryAnalysis, StoryAnalyzeMode, StoryMode, StoryPageData } from './storyTypes'

function toMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

/** Story Studio step 1: fetch a web page, then AI-refine its text. */
export function useStorySource(
  getProvider: () => LLMProvider,
  model: string,
  initial?: {
    page: StoryPageData
    analysis: StoryAnalysis | null
    analyzeMode?: StoryAnalyzeMode
  },
  mode: StoryMode = 'book',
  onAnalyzed?: (page: StoryPageData, analysis: StoryAnalysis) => void,
  onExtractStart?: (url: string, analyzeMode: StoryAnalyzeMode) => void,
  onExtracted?: (page: StoryPageData, analyzeMode: StoryAnalyzeMode, previousId: string) => void,
) {
  const onAnalyzedRef = useRef(onAnalyzed)
  useEffect(() => { onAnalyzedRef.current = onAnalyzed }, [onAnalyzed])
  const onExtractStartRef = useRef(onExtractStart)
  useEffect(() => { onExtractStartRef.current = onExtractStart }, [onExtractStart])
  const onExtractedRef = useRef(onExtracted)
  useEffect(() => { onExtractedRef.current = onExtracted }, [onExtracted])
  const modeRef = useRef(mode)
  useEffect(() => { modeRef.current = mode }, [mode])
  const [analyzeMode, setAnalyzeMode] = useState<StoryAnalyzeMode>(
    () => initial?.analysis?.analyzeMode ?? initial?.analyzeMode ?? 'verbatim')
  const analyzeModeRef = useRef(analyzeMode)
  useEffect(() => { analyzeModeRef.current = analyzeMode }, [analyzeMode])
  const [pendingFetchUrl] = useState(() => {
    if (!initial) return ''
    const job = loadStageJob(initial.page.url, 'fetch')
    return (job?.payload as { url?: string } | undefined)?.url ?? ''
  })
  const [pendingAnalyze] = useState(
    () => !!initial && !!loadStageJob(initial.page.url, 'analyze'),
  )
  const [page, setPage] = useState<StoryPageData | null>(
    () => (pendingFetchUrl ? null : initial?.page ?? null),
  )
  const [analysis, setAnalysis] = useState<StoryAnalysis | null>(() => {
    if (pendingFetchUrl || pendingAnalyze) return null
    const saved = initial?.analysis
    if (!saved || mode !== 'book' || !initial?.page || saved.analyzeMode === 'original') {
      return saved ?? null
    }
    const cleaned = cleanArticleText(initial.page.text)
    if (!cleaned) return saved
    const spoken = cleanSpokenNarration(saved.narration)
    return { ...saved, narration: isCompleteNarration(spoken, cleaned) ? spoken : cleaned }
  })
  const [epoch, setEpoch] = useState(() => (initial?.page && !pendingFetchUrl ? 1 : 0))
  const [loading, setLoading] = useState(!!pendingFetchUrl)
  const [analyzing, setAnalyzing] = useState(pendingAnalyze && !pendingFetchUrl)
  const [error, setError] = useState('')
  const [analyzeError, setAnalyzeError] = useState('')
  const fetchAbort = useRef<AbortController | null>(null)
  const analyzeAbort = useRef<AbortController | null>(null)
  const pruneAbort = useRef<AbortController | null>(null)
  const pruneToken = useRef(0)
  const fetchUrlRef = useRef('')
  const analyzeArticleRef = useRef('')

  const stopFetch = useCallback(() => {
    if (fetchUrlRef.current) clearStageJob(fetchUrlRef.current, 'fetch')
    fetchAbort.current?.abort()
  }, [])
  const stopAnalyze = useCallback(() => {
    if (analyzeArticleRef.current) clearStageJob(analyzeArticleRef.current, 'analyze')
    analyzeAbort.current?.abort()
  }, [])

  useEffect(() => () => {
    fetchAbort.current?.abort()
    analyzeAbort.current?.abort()
    pruneAbort.current?.abort()
  }, [])

  // Saved pages are re-checked on open so broken/blank images are cleaned up.
  useEffect(() => {
    const savedPage = initial?.page
    if (!savedPage || !savedPage.images.length) return
    const abort = new AbortController()
    pruneAbort.current?.abort()
    pruneAbort.current = abort
    const token = pruneToken.current + 1
    pruneToken.current = token
    void findBrokenImageIds(savedPage.images, abort.signal).then((broken) => {
      if (abort.signal.aborted || pruneToken.current !== token || !broken.size) return
      setPage((prev) => {
        if (!prev) return prev
        const next = prev.images.filter((image) => !broken.has(image.id))
        return next.length === prev.images.length ? prev : { ...prev, images: next }
      })
    })
    return () => abort.abort()
  }, [initial])

  const extract = useCallback(async (rawUrl: string): Promise<StoryPageData | null> => {
    const url = rawUrl.trim()
    if (!url) { setError('请输入网页链接'); return null }
    fetchAbort.current?.abort()
    analyzeAbort.current?.abort()
    const abort = new AbortController()
    fetchAbort.current = abort
    fetchUrlRef.current = url
    setError('')
    setAnalyzeError('')
    setLoading(true)
    const startedAt = Date.now()
    saveStageJob({
      id: `fetch-${startedAt}`, articleId: url, kind: 'fetch', startedAt,
      phase: 'fetching', label: '读取网页中', payload: { url },
    })
    onExtractStartRef.current?.(url, analyzeModeRef.current)
    try {
      const data = await fetchStoryPage(url, abort.signal)
      if (abort.signal.aborted) return null
      clearStageJob(url, 'fetch')
      setPage(data)
      setAnalysis(null)
      setEpoch((value) => value + 1)
      onExtractedRef.current?.(data, analyzeModeRef.current, url)
      // Drop broken / blank / icon-sized images in the background.
      pruneAbort.current?.abort()
      const prune = new AbortController()
      pruneAbort.current = prune
      const token = pruneToken.current + 1
      pruneToken.current = token
      void findBrokenImageIds(data.images, prune.signal).then((broken) => {
        if (prune.signal.aborted || pruneToken.current !== token || !broken.size) return
        setPage((prev) => {
          if (!prev) return prev
          const next = prev.images.filter((image) => !broken.has(image.id))
          return next.length === prev.images.length ? prev : { ...prev, images: next }
        })
      })
      return data
    } catch (cause) {
      if (!abort.signal.aborted) {
        clearStageJob(url, 'fetch')
        setError(toMessage(cause))
      }
      return null
    } finally {
      if (fetchAbort.current === abort) {
        fetchAbort.current = null
        setLoading(false)
      }
    }
  }, [])

  const removeImage = useCallback((id: string) => {
    setPage((prev) => prev
      ? { ...prev, images: prev.images.filter((image) => image.id !== id) }
      : prev)
  }, [])

  const analyze = useCallback(async (target?: StoryPageData): Promise<StoryAnalysis | null> => {
    const pageData = target ?? page
    if (!pageData) return null
    analyzeAbort.current?.abort()
    const abort = new AbortController()
    analyzeAbort.current = abort
    const articleId = pageData.url
    analyzeArticleRef.current = articleId
    const startedAt = Date.now()
    saveStageJob({
      id: `analyze-${startedAt}`, articleId, kind: 'analyze', startedAt,
      phase: 'analyzing', label: 'AI 分析中',
      payload: { mode: modeRef.current, analyzeMode: analyzeModeRef.current },
    })
    setAnalyzeError('')
    // Re-refining replaces the old result: hide it while the new call runs.
    setAnalysis(null)
    setAnalyzing(true)
    try {
      const provider = getProvider()
      const result = await analyzeStoryPage(
        pageData, provider, model, abort.signal, modeRef.current, analyzeModeRef.current,
      )
      if (abort.signal.aborted) return null
      clearStageJob(articleId, 'analyze')
      setAnalysis(result)
      onAnalyzedRef.current?.(pageData, result)
      return result
    } catch (cause) {
      if (!abort.signal.aborted) {
        clearStageJob(articleId, 'analyze')
        setAnalyzeError(toMessage(cause))
      }
      return null
    } finally {
      if (analyzeAbort.current === abort) {
        analyzeAbort.current = null
        setAnalyzing(false)
      }
    }
  }, [getProvider, model, page])

  useEffect(() => {
    if (pendingFetchUrl) {
      void (async () => {
        const loaded = await extract(pendingFetchUrl)
        if (loaded) void analyze(loaded)
      })()
    } else if (pendingAnalyze && initial?.page) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void analyze(initial.page)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return {
    page, analysis, epoch, loading, analyzing, error, analyzeError,
    analyzeMode, setAnalyzeMode,
    extract, analyze, removeImage, stopFetch, stopAnalyze,
  }
}

export type StorySourceState = ReturnType<typeof useStorySource>

/**
 * Local ComfyUI connector: claims render jobs from the comfy_jobs queue,
 * runs them on this machine's ComfyUI and uploads results to cloud storage.
 * Also syncs saved workflows into comfy_workflows and heartbeats into
 * comfy_connectors. Run with `npm run connector` (needs .env.local filled).
 */
import { readFileSync } from 'node:fs'
import { hostname } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'
import { contentTypeOf, createComfyClient, extractImages, findHistoryError } from './comfy.mjs'
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
/** Load KEY=VALUE pairs from the repo-root .env.local (never overrides real env). */
function loadDotEnv() {
  let text = ''
  try { text = readFileSync(join(root, '.env.local'), 'utf8') } catch { return }
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/)
    if (!match || line.trimStart().startsWith('#')) continue
    const [, key, raw] = match
    if (process.env[key] !== undefined) continue
    process.env[key] = raw.replace(/^['"]|['"]$/g, '')
  }
}
loadDotEnv()
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || ''
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
  || process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || ''
const COMFY_BASE = process.env.COMFY_BASE_URL || 'http://127.0.0.1:8188'
const CONNECTOR_ID = process.env.CONNECTOR_ID || hostname()
const CLIENT_ID = `ai-factory-connector-${CONNECTOR_ID}`
if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('[connector] 缺少 Supabase 配置：请在仓库根目录 .env.local 里填 VITE_SUPABASE_URL 和 VITE_SUPABASE_PUBLISHABLE_KEY（或 SUPABASE_SERVICE_ROLE_KEY）。')
  process.exit(1)
}
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } })
const comfy = createComfyClient(COMFY_BASE)
let currentJobId = null
let workflowsSynced = 0
let schemaMissing = false
function schemaHint(error) {
  return /comfy_jobs|comfy_workflows|comfy_connectors|schema cache|PGRST205|Could not find the table/i.test(error?.message ?? '')
}
async function heartbeat() {
  const stats = await comfy.systemStats().catch(() => null)
  const { error } = await supabase.from('comfy_connectors').upsert({
    id: CONNECTOR_ID,
    status: {
      comfyOnline: !!stats,
      comfyVersion: stats?.version ?? null,
      currentJobId,
      workflowsSynced,
    },
    last_seen_at: new Date().toISOString(),
  })
  if (error && !schemaMissing && schemaHint(error)) {
    schemaMissing = true
    console.error('[connector] 还没建表：请在共享 Supabase 项目的 SQL Editor 运行仓库里的 supabase/schema.sql，然后重启连接器。')
  }
  return stats
}
/** Push every saved ComfyUI workflow (raw JSON, as-is) to comfy_workflows. */
async function syncWorkflows() {
  const paths = await comfy.listWorkflowPaths().catch(() => [])
  let count = 0
  for (const path of paths) {
    try {
      const raw = await comfy.loadWorkflow(path)
      const { error } = await supabase.from('comfy_workflows')
        .upsert({ path, raw, updated_at: new Date().toISOString() })
      if (!error) count += 1
    } catch { /* one unreadable workflow must not block the rest */ }
  }
  workflowsSynced = count
  if (count) console.log(`[connector] 已同步 ${count} 个工作流到云端`)
  return count
}
/** Claim the oldest queued job with a conditional update (single-winner). */
async function claimJob() {
  const { data, error } = await supabase.from('comfy_jobs')
    .select('id').eq('status', 'queued').order('created_at').limit(1).maybeSingle()
  if (error || !data) return null
  const { data: claimed, error: claimError } = await supabase.from('comfy_jobs')
    .update({
      status: 'running', connector_id: CONNECTOR_ID,
      started_at: new Date().toISOString(), progress: 10,
    })
    .eq('id', data.id).eq('status', 'queued')
    .select().maybeSingle()
  if (claimError || !claimed) return null
  return claimed
}
async function patchJob(id, patch) {
  const { error } = await supabase.from('comfy_jobs')
    .update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id)
  if (error) console.error(`[connector] 更新任务 ${id} 失败：${error.message}`)
}
async function isCancelRequested(id) {
  const { data } = await supabase.from('comfy_jobs')
    .select('cancel_requested').eq('id', id).maybeSingle()
  return data?.cancel_requested === true
}
async function runJob(job) {
  currentJobId = job.id
  console.log(`[connector] 开始任务 ${job.id}（工作流：${job.workflow_name}）`)
  let promptId = ''
  try {
    await comfy.validateCheckpoint(job.graph)
    promptId = await comfy.submitPrompt(job.graph, CLIENT_ID)
    await patchJob(job.id, { prompt_id: promptId, progress: 30 })
    const deadline = Date.now() + 10 * 60 * 1000
    while (Date.now() < deadline) {
      if (await isCancelRequested(job.id).catch(() => false)) {
        await comfy.stopPrompt(promptId)
        await patchJob(job.id, {
          status: 'cancelled', progress: 0,
          finished_at: new Date().toISOString(), error: '已在管理页/前端停止',
        })
        console.log(`[connector] 任务 ${job.id} 已停止`)
        return
      }
      const history = await comfy.getHistory(promptId).catch(() => null)
      const failure = findHistoryError(history)
      if (failure) throw new Error(failure)
      const images = extractImages(history)
      if (images.length) {
        const [image] = images
        const bytes = await comfy.downloadImage(image)
        const resultPath = `${job.id}.${image.filename.split('.').pop()?.toLowerCase() || 'png'}`
        const { error } = await supabase.storage.from('comfy-renders')
          .upload(resultPath, bytes, { contentType: contentTypeOf(image.filename), upsert: true })
        if (error) throw new Error(`结果图上传失败：${error.message}`)
        await patchJob(job.id, {
          status: 'succeeded', progress: 100, result_path: resultPath,
          result_filename: image.filename, finished_at: new Date().toISOString(),
        })
        console.log(`[connector] 任务 ${job.id} 完成（${image.filename}）`)
        return
      }
      await patchJob(job.id, { progress: 60 })
      await sleep(1500)
    }
    throw new Error('ComfyUI 出图超时（10 分钟）')
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause)
    await patchJob(job.id, {
      status: 'failed', error: message.slice(0, 500),
      finished_at: new Date().toISOString(),
    })
    console.error(`[connector] 任务 ${job.id} 失败：${message}`)
  } finally {
    currentJobId = null
  }
}
/** Jobs left `running` by a previous crash of this connector go back to the queue. */
async function recoverStaleJobs() {
  const staleBefore = new Date(Date.now() - 15 * 60 * 1000).toISOString()
  const { data, error } = await supabase.from('comfy_jobs')
    .update({
      status: 'queued', progress: 0, started_at: null, prompt_id: null,
      error: '连接器重启，任务重新排队', updated_at: new Date().toISOString(),
    })
    .eq('connector_id', CONNECTOR_ID).eq('status', 'running')
    .lt('started_at', staleBefore).select('id')
  if (error) return
  if (data?.length) console.log(`[connector] 已重新排队 ${data.length} 个中断的任务`)
}
async function main() {
  const stats = await comfy.systemStats().catch(() => null)
  console.log(`[connector] ${CONNECTOR_ID} 启动，ComfyUI ${COMFY_BASE} ${stats ? `已连接（${stats.version}）` : '未连接（先启动 ComfyUI）'}`)
  await heartbeat()
  if (schemaMissing) process.exit(1)
  await recoverStaleJobs()
  await syncWorkflows().catch((cause) =>
    console.error(`[connector] 工作流同步失败：${cause instanceof Error ? cause.message : String(cause)}`))
  let lastSync = Date.now()
  let lastBeat = 0
  for (;;) {
    if (Date.now() - lastBeat > 5000) {
      lastBeat = Date.now()
      await heartbeat().catch(() => {})
    }
    if (Date.now() - lastSync > 60_000) {
      lastSync = Date.now()
      await syncWorkflows().catch(() => {})
    }
    const job = await claimJob().catch(() => null)
    if (job) await runJob(job)
    else await sleep(2000)
  }
}
main().catch((cause) => {
  console.error(`[connector] 启动失败：${cause instanceof Error ? cause.message : String(cause)}`)
  process.exit(1)
})

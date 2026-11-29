// S1 quality comparison: same outline + same prompt, different local models.
// Usage: node services/comic-factory/scripts/eval-s1.mjs ["story outline"]
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const promptPath = fileURLToPath(new URL('../prompts/s1.md', import.meta.url))
const doc = readFileSync(promptPath, 'utf8')
const blocks = [...doc.matchAll(/```[a-zA-Z]*\n([\s\S]*?)```/g)].map((m) => m[1].trim())
const [system, template] = blocks

const OUTLINE = process.argv[2] || [
  '少女林夏在赛博朋克雨夜的城市街头发现一只会说话的机械猫。',
  '它带她穿过霓虹废墟，找到一枚丢失的记忆芯片。',
  '最后她在天台上与机械猫告别，决定重建城市。',
].join('')
const MODELS = ['qwen3:8b', 'qwen3:14b', 'qwen3.8:latest']
const BASE = process.env.OLLAMA_BASE || 'http://127.0.0.1:11434'

function render(input) {
  return template
    .replaceAll('{{TITLE}}', '雨夜的机械猫')
    .replaceAll('{{OUTLINE}}', input)
    .replaceAll('{{CONTEXT_TAIL}}', '')
    .replaceAll('{{INSTRUCTION}}', '请根据标题与大纲写出故事开篇，画面感强，对话精练。')
    .replaceAll('{{TARGET_CHARS}}', '800')
}

async function run(model) {
  const response = await fetch(`${BASE}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      system,
      prompt: render(OUTLINE),
      stream: false,
      think: false,
      options: { temperature: 0.85, num_predict: 8192, num_ctx: 16384 },
    }),
  })
  if (!response.ok) throw new Error(`${model}: HTTP ${response.status} ${await response.text()}`)
  const data = await response.json()
  return (data.response || '').trim()
}

const out = [`# S1 eval — ${new Date().toISOString()}`, '', `大纲：${OUTLINE}`, '']
for (const model of MODELS) {
  process.stdout.write(`${model} ... `)
  const started = Date.now()
  try {
    const text = await run(model)
    const seconds = ((Date.now() - started) / 1000).toFixed(1)
    out.push(`## ${model}（${seconds}s / ${text.length} 字）`, '', text, '')
    console.log(`${seconds}s / ${text.length} 字`)
  } catch (error) {
    out.push(`## ${model} — FAILED`, '', String(error), '')
    console.log(`FAILED: ${error.message}`)
  }
}

const dir = path.resolve('data/eval')
mkdirSync(dir, { recursive: true })
const file = path.join(dir, `s1-${Date.now()}.md`)
writeFileSync(file, out.join('\n'), 'utf8')
console.log(`结果已写入：${file}`)

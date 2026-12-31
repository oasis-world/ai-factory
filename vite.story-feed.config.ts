import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

const fromRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url))

/** Standalone build that ships ONLY the /story-feed page to Cloudflare Pages. */
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, fromRoot('.'), 'VITE_')
  return {
    root: fromRoot('./apps/web/feed'),
    publicDir: fromRoot('./apps/web/public'),
    envDir: fromRoot('.'),
    plugins: [
      react(),
      {
        name: 'story-feed-redirects',
        generateBundle() {
          this.emitFile({ type: 'asset', fileName: '_redirects', source: '/* /index.html 200\n' })
          this.emitFile({ type: 'asset', fileName: '_headers', source: '/*\n  Cache-Control: no-cache\n' })
          const worker = readFileSync(fromRoot('./workers/storyShareWorker.js'), 'utf8')
            .replace('__STORY_SUPABASE_URL__', JSON.stringify(env.VITE_SUPABASE_URL || ''))
            .replace('__STORY_SUPABASE_KEY__', JSON.stringify(env.VITE_SUPABASE_PUBLISHABLE_KEY || ''))
          this.emitFile({ type: 'asset', fileName: '_worker.js', source: worker })
        },
      },
    ],
    resolve: {
      alias: {
        '@prompt-engine': fromRoot('./services/prompt-engine'),
        '@prompt-types': fromRoot('./packages/shared/prompt-types'),
        '@llm': fromRoot('./packages/shared/llm'),
        '@comic': fromRoot('./services/comic-factory'),
      },
    },
    build: {
      outDir: fromRoot('./dist-story-feed'),
      emptyOutDir: true,
    },
  }
})

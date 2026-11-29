import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const fromRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig({
  root: 'apps/web',
  plugins: [react()],
  resolve: {
    alias: {
      '@prompt-engine': fromRoot('./services/prompt-engine'),
      '@prompt-types': fromRoot('./packages/shared/prompt-types'),
      '@llm': fromRoot('./packages/shared/llm'),
      '@comic': fromRoot('./services/comic-factory'),
    },
  },
  server: {
    // The browser talks to Ollama through Vite so we avoid CORS issues in dev.
    // A production deployment replaces this with a server-side provider proxy.
    proxy: {
      '/ollama': {
        target: 'http://127.0.0.1:11434',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/ollama/, ''),
      },
    },
  },
  build: {
    outDir: fromRoot('./dist'),
    emptyOutDir: true,
  },
})

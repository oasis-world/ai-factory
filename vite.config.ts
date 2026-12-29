import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { opencodeProxy } from './vite/opencodeProxy.ts'
import { storyProxy } from './vite/storyProxy.ts'
import { audioStudioProxy } from './vite/audioStudioProxy.ts'

const fromRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    root: 'apps/web',
    // .env.local lives at the repo root (see .env.local.example); without this
    // Vite only looks under the apps/web root and VITE_* vars never load.
    envDir: fromRoot('.'),
    plugins: [
      react(),
      opencodeProxy(
        env.OPENCODE_API_KEY ?? '',
        env.OPENCODE_MODEL || undefined,
        env.OPENCODE_BASE_URL || undefined,
      ),
      storyProxy(),
      audioStudioProxy(),
    ],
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
        // Local ComfyUI: REST + websocket go through Vite to avoid CORS.
        // Keep the browser's original Host header: ComfyUI 0.46 rejects requests
        // whose Host and Origin hostnames differ (403 on POST /prompt and /ws).
        '/comfy': {
          target: 'http://127.0.0.1:8188',
          changeOrigin: false,
          ws: true,
          rewrite: (path) => path.replace(/^\/comfy/, ''),
        },
      },
    },
    build: {
      outDir: fromRoot('./dist'),
      emptyOutDir: true,
    },
  }
})

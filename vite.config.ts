import { connect } from 'node:net'
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

const API_HOST = '127.0.0.1'
const API_PORT = 8787

function isPortOpen(host: string, port: number): Promise<boolean> {
  return new Promise((done) => {
    const socket = connect({ host, port })
    socket.setTimeout(500, () => {
      socket.destroy()
      done(false)
    })
    socket.once('connect', () => {
      socket.end()
      done(true)
    })
    socket.once('error', () => done(false))
  })
}

async function waitForApi(timeoutMs = 15_000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await isPortOpen(API_HOST, API_PORT)) return
    await new Promise((r) => setTimeout(r, 250))
  }
}

/** Avoid 502 / ECONNREFUSED on /api while Wrangler is still booting during `npm run dev`. */
function waitForBackendPlugin(): Plugin {
  let pendingWait: Promise<void> | null = null
  return {
    name: 'wait-for-worker-api',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (!req.url?.startsWith('/api')) {
          next()
          return
        }
        isPortOpen(API_HOST, API_PORT)
          .then((open) => {
            if (open) return
            pendingWait ??= waitForApi().finally(() => {
              pendingWait = null
            })
            return pendingWait
          })
          .then(
            () => {
              if (!req.destroyed) next()
            },
            () => {
              if (!req.destroyed) next()
            },
          )
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), waitForBackendPlugin()],
  root: 'src/frontend',
  build: {
    outDir: '../../dist',
    emptyOutDir: true,
  },
  resolve: {
    alias: {
      '@': resolve(import.meta.dirname, 'src/frontend/src'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: `http://${API_HOST}:${API_PORT}`,
        changeOrigin: true,
      },
    },
  },
})

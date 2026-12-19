import { defineConfig } from 'vitest/config'
import { resolve } from 'node:path'
import { cloudflareTest } from '@cloudflare/vitest-plugin'

// Load local tooling values (DATABASE_URL, TEST_DATABASE_URL, JWT_SECRET)
// from .env when the shell has not already provided them.
try {
  process.loadEnvFile(resolve(import.meta.dirname, '.env'))
} catch {
  // .env is optional, especially in CI where values come from the environment.
}

process.env.JWT_SECRET ??= 'test-only-jwt-secret'
if (process.env.TEST_DATABASE_URL) {
  process.env.CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE = process.env.TEST_DATABASE_URL
}

export default defineConfig({
  plugins: [
      cloudflareTest({
        wrangler: { configPath: './wrangler.jsonc' },
        miniflare: {
          bindings: {
            JWT_SECRET: 'test-only-jwt-secret',
            TEST_DATABASE: process.env.TEST_DATABASE_URL ? '1' : '',
          },
        },
      }),
  ],
  resolve: {
    alias: {
      '@': resolve(import.meta.dirname, 'src'),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // The real Workers runtime is cold-started per test file; allow slower
    // first requests on local machines without masking genuine hangs.
    testTimeout: 30_000,
    onUnhandledError(error) {
      // pg-cloudflare's read loop rejects when the local Hyperdrive proxy
      // aborts a connection during teardown. Query failures still reject, and
      // every other unhandled error still fails the run.
      if (error.name === 'TypeError' && error.message === 'This socket has been closed.') return false
    },
  },
})

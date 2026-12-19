import app from '@/app/app'
import { runDueClaimCallbacks } from '@/app/Services/ClaimCallbackRunner'

export { RateLimiter } from '@/app/DurableObjects/RateLimiter'

/**
 * Worker entrypoint - Cloudflare Workers default export.
 * `app` is built in `src/app/app.ts` (Laravel bootstrap equivalent).
 * The scheduled handler retries pending TheBrainlogic claim callbacks.
 */
export default {
  fetch: (request, env, ctx) => app.fetch(request, env, ctx),
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(runDueClaimCallbacks(env))
  },
} satisfies ExportedHandler<Env>

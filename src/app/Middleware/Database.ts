import { createMiddleware } from 'hono/factory'
import type { AppEnv } from '@/app/Env'
import { connectDb } from '@/database/client'

/**
 * Opens a request-scoped PostgreSQL client through Hyperdrive and closes it
 * once the response is produced. Workers sockets do not survive past the
 * request that opened them, so connections must not be pooled in module state.
 */
export const database = createMiddleware<AppEnv>(async (c, next) => {
  const { db, close } = connectDb(c.env.HYPERDRIVE.connectionString)
  c.set('db', db)
  try {
    await next()
  } finally {
    // Close before the request ends: Workers terminates sockets that outlive
    // the request, which would turn a graceful `end()` into a socket error.
    await close()
  }
})

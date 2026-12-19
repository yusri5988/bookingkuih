import { defineRelations } from 'drizzle-orm'
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres'
import { Client } from 'pg'
import * as schema from '@/database/schema'

/**
 * Drizzle database handle for PostgreSQL.
 *
 * Cloudflare Workers are request-scoped: a socket opened during one request is
 * closed when that request finishes. Hyperdrive handles the real connection
 * pool at the edge, so each request creates one short-lived `pg.Client` and
 * closes it with `client.end()`.
 *
 * The client connects lazily, so requests that never touch the database
 * (health checks, static assets, rejected auth, validation errors) do not
 * consume a database connection.
 */
export const relations = defineRelations(schema)

export type Database = NodePgDatabase<typeof relations>

export type DbConnection = {
  db: Database
  /** Closes the socket if it was opened. Safe to call unconditionally. */
  close: () => Promise<void>
}

export function connectDb(connectionString: string): DbConnection {
  const client = new Client({ connectionString, connectionTimeoutMillis: 10_000 })
  // pg-cloudflare re-emits socket errors after `end()`; without a listener the
  // runtime treats them as unhandled. Query failures still reject normally.
  client.on('error', () => {})
  let opened = false
  let connecting: Promise<void> | undefined

  const ready = async () => {
    if (opened) return
    connecting ??= client.connect().then(() => { opened = true })
    await connecting
  }

  const query = ((...args: unknown[]) =>
    ready().then(() => (client.query as (...params: unknown[]) => unknown)(...args))) as Client['query']

  return {
    // Drizzle only needs `query`; the lazy facade opens the socket on demand.
    db: drizzle({ client: { query } as unknown as Client, relations }),
    close: async () => {
      if (!opened) return
      opened = false
      await client.end().catch(() => {})
    },
  }
}

import { existsSync } from 'node:fs'
import { connect } from 'node:net'
import { resolve } from 'node:path'
import EmbeddedPostgres from 'embedded-postgres'

const dataDir = resolve('.pgdata')
const port = 5432
const user = 'bookingkuih'
const password = 'bookingkuih'
const databases = ['bookingkuih', 'bookingkuih_test']
const command = process.argv[2] ?? 'start'

function createCluster() {
  return new EmbeddedPostgres({
    databaseDir: dataDir,
    user,
    password,
    port,
    persistent: true,
    autoRehydrateSymlinks: true,
    onLog: (message) => {
      if (process.env.PG_LOG === '1') console.log('[pg]', message)
    },
  })
}

function portIsOpen() {
  return new Promise((resolvePort) => {
    const socket = connect({ host: '127.0.0.1', port })
    socket.once('connect', () => {
      socket.end()
      resolvePort(true)
    })
    socket.once('error', () => resolvePort(false))
  })
}

async function start() {
  if (await portIsOpen()) {
    console.log(`PostgreSQL is already running on 127.0.0.1:${port}.`)
    return
  }

  const pg = createCluster()
  if (!existsSync(resolve(dataDir, 'PG_VERSION'))) {
    console.log('Initialising local PostgreSQL cluster in .pgdata ...')
    await pg.initialise()
  }

  await pg.start()
  for (const name of databases) {
    try {
      await pg.createDatabase(name)
      console.log(`Created database "${name}".`)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if (!/already exists/i.test(message)) throw error
    }
  }

  console.log(`PostgreSQL ready: postgres://${user}:${password}@127.0.0.1:${port}/bookingkuih`)
  console.log('Press Ctrl+C to stop.')

  const shutdown = async () => {
    await pg.stop().catch(() => {})
    process.exit(0)
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)

  // Keep the Node process (and the exit hook) alive while Postgres runs.
  setInterval(() => {}, 1 << 30)
}

async function stop() {
  if (!(await portIsOpen())) {
    console.log('PostgreSQL is not running.')
    return
  }
  const pg = createCluster()
  await pg.stop()
  console.log('PostgreSQL stopped.')
}

if (command === 'start') {
  await start()
} else if (command === 'stop') {
  await stop()
} else {
  console.error('Usage: node scripts/pg.mjs <start|stop>')
  process.exit(1)
}

import { readFile } from 'node:fs/promises'
import { Client } from 'pg'

async function loadDotEnv() {
  if (process.env.DATABASE_URL) return
  try {
    const text = await readFile(new URL('../.env', import.meta.url), 'utf8')
    for (const line of text.split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/)
      if (!match) continue
      const [, key, rawValue] = match
      if (!key || process.env[key] !== undefined) continue
      process.env[key] = rawValue.replace(/^(['"])(.*)\1$/, '$2')
    }
  } catch {
    // .env is optional; DATABASE_URL may come from the shell.
  }
}

await loadDotEnv()

const connectionString = process.env.DATABASE_URL
if (!connectionString) {
  console.error('DATABASE_URL is required to seed the database.')
  process.exit(1)
}

const seedSql = await readFile(new URL('../src/database/seeders/seed.sql', import.meta.url), 'utf8')
const client = new Client({ connectionString })
client.on('error', () => {})

await client.connect()
try {
  await client.query(seedSql)
  console.log('Seed data applied.')
} finally {
  await client.end()
}

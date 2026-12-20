import { exports, env } from 'cloudflare:workers'
import { Client } from 'pg'
import { beforeAll, describe, expect, it } from 'vitest'
import schemaSql from '@/database/migrations/20261205055841_init/migration.sql?raw'

const passwordHash = 'pbkdf2$120000$ZGVtby1zYWx0LTE2$mQbiV_eW3dNqYlkuF-SaN6KC1nymWA3tUzZh64DMTyc'
let loginClientIp = 1

const connectionString = env.HYPERDRIVE?.connectionString
const enabled = Boolean(connectionString) && (env as unknown as { TEST_DATABASE?: string }).TEST_DATABASE === '1'
const db = enabled ? new Client({ connectionString, connectionTimeoutMillis: 15_000 }) : undefined
if (db) db.on('error', () => {})
const describeDb = describe.skipIf(!enabled)

const TABLES = ['password_reset_tokens', 'auth_sessions', 'users']

beforeAll(async () => {
  if (!db) return
  await db.connect()
  await db.query(`DROP TABLE IF EXISTS ${TABLES.join(', ')} CASCADE`)
  await db.query(schemaSql)
  await db.query(
    `INSERT INTO users (name, email, password_hash, role, created_at, updated_at) VALUES
      ('Admin User', 'admin@example.com', $1, 'admin', now(), now()),
      ('Normal User', 'user@example.com', $1, 'user', now(), now())`,
    [passwordHash]
  )
})

async function login(email: string): Promise<string> {
  const response = await exports.default.fetch('http://worker.test/api/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'CF-Connecting-IP': `198.51.100.${loginClientIp++}`,
    },
    body: JSON.stringify({ email, password: 'password123' }),
  })

  expect(response.status).toBe(200)
  const body = await response.json<{ data: { token: string } }>()
  return body.data.token
}

function bearer(token: string): HeadersInit {
  return { Authorization: `Bearer ${token}` }
}

describeDb('Worker integration', () => {
  it('denies user management to unauthenticated requests', async () => {
    const response = await exports.default.fetch('http://worker.test/api/users')

    expect(response.status).toBe(401)
    await expect(response.json()).resolves.toEqual({ message: 'Unauthenticated.' })
  })

  it('denies user management to authenticated non-admin users', async () => {
    const token = await login('user@example.com')
    const response = await exports.default.fetch('http://worker.test/api/users', {
      headers: bearer(token),
    })

    expect(response.status).toBe(403)
    await expect(response.json()).resolves.toEqual({ message: 'Forbidden.' })
  })

  it('returns a paginated user list to admins', async () => {
    const token = await login('admin@example.com')
    const response = await exports.default.fetch('http://worker.test/api/users?page=1&perPage=1', {
      headers: bearer(token),
    })

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toMatchObject({
      data: [{ email: 'admin@example.com', role: 'admin' }],
      meta: { page: 1, perPage: 1, total: 2 },
    })
  })

  it('keeps registration public and assigns the safe default role', async () => {
    const response = await exports.default.fetch('http://worker.test/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Registered User',
        email: 'registered@example.com',
        password: 'password123',
        role: 'admin',
      }),
    })

    expect(response.status).toBe(201)
    await expect(response.json()).resolves.toMatchObject({
      data: { email: 'registered@example.com', role: 'user' },
    })
  })

  it('returns JSON for scoped not-found errors', async () => {
    const token = await login('admin@example.com')
    const response = await exports.default.fetch('http://worker.test/api/users/9999', {
      headers: bearer(token),
    })

    expect(response.status).toBe(404)
    await expect(response.json()).resolves.toEqual({ message: 'User not found.' })
  })

  it('revokes the current persisted session on logout', async () => {
    const token = await login('user@example.com')
    const logout = await exports.default.fetch('http://worker.test/api/auth/logout', {
      method: 'POST',
      headers: bearer(token),
    })
    expect(logout.status).toBe(200)

    const afterLogout = await exports.default.fetch('http://worker.test/api/users/me', {
      headers: bearer(token),
    })
    expect(afterLogout.status).toBe(401)
  })

  it('revokes every session after a password change', async () => {
    const firstToken = await login('user@example.com')
    const secondToken = await login('user@example.com')

    const update = await exports.default.fetch('http://worker.test/api/users/password', {
      method: 'PATCH',
      headers: {
        ...bearer(firstToken),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        currentPassword: 'password123',
        password: 'new-password123',
        passwordConfirmation: 'new-password123',
      }),
    })
    expect(update.status).toBe(200)

    for (const token of [firstToken, secondToken]) {
      const response = await exports.default.fetch('http://worker.test/api/users/me', {
        headers: bearer(token),
      })
      expect(response.status).toBe(401)
    }
  })

  it('deletes account with valid password and revokes sessions', async () => {
    const token = await login('admin@example.com')
    const response = await exports.default.fetch('http://worker.test/api/users/profile', {
      method: 'DELETE',
      headers: {
        ...bearer(token),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ password: 'password123' }),
    })
    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({ data: { message: 'Account deleted successfully.' } })

    const me = await exports.default.fetch('http://worker.test/api/users/me', {
      headers: bearer(token),
    })
    expect(me.status).toBe(401)
  })

  it('rate limits repeated login attempts from one client address', async () => {
    const clientIp = '198.51.100.41'
    const sendLogin = () => exports.default.fetch('http://worker.test/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'CF-Connecting-IP': clientIp,
      },
      body: JSON.stringify({ email: 'missing@example.com', password: 'wrong-password' }),
    })

    for (let attempt = 0; attempt < 10; attempt++) {
      expect((await sendLogin()).status).toBe(401)
    }

    const limited = await sendLogin()
    expect(limited.status).toBe(429)
    expect(Number(limited.headers.get('Retry-After'))).toBeGreaterThan(0)
  })

  it('rate limits public registrations from one client address', async () => {
    const clientIp = '198.51.100.42'
    for (let attempt = 0; attempt < 5; attempt++) {
      const response = await exports.default.fetch('http://worker.test/api/auth/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': clientIp,
        },
        body: JSON.stringify({
          name: `Rate Limited ${attempt}`,
          email: `rate-limited-${attempt}@example.com`,
          password: 'password123',
        }),
      })
      expect(response.status).toBe(201)
    }

    const limited = await exports.default.fetch('http://worker.test/api/auth/register', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'CF-Connecting-IP': clientIp,
      },
      body: JSON.stringify({
        name: 'Rate Limited 6',
        email: 'rate-limited-6@example.com',
        password: 'password123',
      }),
    })

    expect(limited.status).toBe(429)
  })
})

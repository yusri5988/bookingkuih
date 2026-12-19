import { describe, it, expect } from 'vitest'
import app from '@/app/app'
import type { AppEnv } from '@/app/Env'

/**
 * Minimal Hyperdrive mock. `connectDb()` opens its socket lazily, so routes that
 * never query the database (health, CORS, rejected auth, validation errors) do
 * not need a reachable PostgreSQL server.
 */
const env: AppEnv['Bindings'] = {
  HYPERDRIVE: {
    connectionString: 'postgres://test:test@127.0.0.1:5432/test',
  } as unknown as Hyperdrive,
  JWT_SECRET: 'test-secret',
  APP_NAME: 'bookingkuih',
  CORS_ORIGINS: 'https://app.example.test',
  THEBRAINLOGIC_MARKETING_API_URL: 'https://thebrainlogic.com',
  THEBRAINLOGIC_MARKETING_PRODUCT_SLUG: 'booking-kuih',
  THEBRAINLOGIC_MARKETING_PRODUCT_API_KEY: 'test-api-key',
  THEBRAINLOGIC_MARKETING_PRODUCT_INTEGRATION_SECRET: 'test-integration-secret',
  RATE_LIMITER: {
    idFromName: (name: string) => name,
    get: () => ({
      consume: async () => ({
        allowed: true,
        current: 1,
        remaining: 9,
        retryAfterSeconds: 60,
      }),
    }),
  } as unknown as AppEnv['Bindings']['RATE_LIMITER'],
  ASSETS: {
    fetch: async () => new Response('<div id="root"></div>', { status: 200 }),
  } as unknown as Fetcher,
  EMAIL: {
    send: async () => ({ messageId: 'test-email-id' }),
  },
  UPLOADS: {
    get: async () => null,
    put: async () => ({}),
    head: async () => null,
    delete: async () => {},
    list: async () => ({ objects: [], truncated: false }),
  } as unknown as R2Bucket,
}

describe('web routes', () => {
  it('GET / returns service info', async () => {
    const res = await app.request('http://localhost/', {}, env)
    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toMatchObject({ name: 'bookingkuih', status: 'ok' })
  })

  it('GET /health returns ok', async () => {
    const res = await app.request('http://localhost/health', {}, env)
    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toEqual({ status: 'ok' })
  })

  it('returns the SPA shell for unknown non-API routes', async () => {
    const res = await app.request('http://localhost/login', {}, env)
    expect(res.status).toBe(200)
    expect(await res.text()).toContain('<div id="root"></div>')
  })

  it('can add security headers to static responses with immutable headers', async () => {
    const immutableAssetsEnv: AppEnv['Bindings'] = {
      ...env,
      ASSETS: {
        fetch: async () => Response.redirect('https://assets.example.test/index.html'),
      } as unknown as Fetcher,
    }
    const res = await app.request('http://localhost/profile', {}, immutableAssetsEnv)

    expect(res.status).toBe(302)
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff')
  })

  it('returns 404 JSON for unknown API routes', async () => {
    const res = await app.request('http://localhost/api/unknown', {}, env)
    expect(res.status).toBe(404)
    await expect(res.json()).resolves.toEqual({ message: 'Not Found' })
  })
})

describe('api routes', () => {
  it('allows CORS only for configured origins', async () => {
    const allowed = await app.request('http://localhost/api/', {
      headers: { Origin: 'https://app.example.test' },
    }, env)
    const denied = await app.request('http://localhost/api/', {
      headers: { Origin: 'https://untrusted.example' },
    }, env)
    const unset = await app.request('http://localhost/api/', {
      headers: { Origin: 'https://untrusted.example' },
    }, { ...env, CORS_ORIGINS: '' })

    expect(allowed.headers.get('Access-Control-Allow-Origin')).toBe('https://app.example.test')
    expect(denied.headers.get('Access-Control-Allow-Origin')).toBeNull()
    expect(unset.headers.get('Access-Control-Allow-Origin')).toBeNull()
  })

  it('sets security headers and replaces client-supplied request IDs', async () => {
    const res = await app.request('http://localhost/health', {
      headers: { 'X-Request-Id': 'attacker-controlled' },
    }, env)

    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(res.headers.get('Content-Security-Policy')).toContain("frame-ancestors 'none'")
    expect(res.headers.get('X-Request-Id')).not.toBe('attacker-controlled')
    expect(res.headers.get('X-Request-Id')).toMatch(/^[a-f0-9-]{36}$/)
  })

  it('protects the user collection from unauthenticated access', async () => {
    const res = await app.request('http://localhost/api/users', {}, env)
    expect(res.status).toBe(401)
    await expect(res.json()).resolves.toEqual({ message: 'Unauthenticated.' })
  })

  it('GET /api/users/me requires auth', async () => {
    const res = await app.request('http://localhost/api/users/me', {}, env)
    expect(res.status).toBe(401)
  })

  it('returns the standard 422 validation response', async () => {
    const res = await app.request('http://localhost/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '', email: 'invalid', password: 'short' }),
    }, env)

    expect(res.status).toBe(422)
    await expect(res.json()).resolves.toMatchObject({
      message: 'The given data was invalid.',
      errors: {
        name: expect.any(Array),
        email: expect.any(Array),
        password: expect.any(Array),
      },
    })
  })
})

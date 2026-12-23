import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { HTTPException } from 'hono/http-exception'
import { ValidationException } from '@/app/Exceptions/ValidationException'
import type { ClaimCallbackOutbox, ProductLicense } from '@/app/Models/ProductLicense'
import type {
  ClaimCallbackResult,
  PaidOrderDeliveryInput,
  ProductLicenseRepositoryContract,
  RegisterWithLicenseInput,
  RegisterWithLicenseResult,
} from '@/app/Repositories/ProductLicenseRepository'
import {
  ClaimCallbackService,
  processDueClaimCallbacks,
} from '@/app/Services/ClaimCallbackService'
import {
  MarketingWebhookService,
  normalizeLicenseCode,
  verifyTheBrainlogicWebhookSignature,
} from '@/app/Services/MarketingWebhookService'
import { ProductLicenseService } from '@/app/Services/ProductLicenseService'

const now = new Date('2026-12-15T10:00:00.000Z')
const nowMs = now.getTime()
const secret = 'test-integration-secret'
const productSlug = 'booking-kuih'

function sign(rawBody: string, timestamp: number, signingSecret = secret): string {
  const digest = createHmac('sha256', signingSecret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex')
  return `sha256=${digest}`
}

function paidOrderPayload(overrides: { deliveryId?: string; code?: string; slug?: string } = {}) {
  return {
    id: overrides.deliveryId ?? 'delivery-1',
    type: 'product.order.paid',
    createdAt: '2026-12-15T09:59:00.000Z',
    data: {
      product: { id: 1, name: 'BookingKuih', slug: overrides.slug ?? productSlug },
      order: {
        id: 42,
        orderNumber: 'ORD-20261215-ABC123',
        amountMinor: 9900,
        currency: 'MYR',
        paymentMethod: 'fpx',
        paidAt: '2026-12-15T09:58:00.000Z',
      },
      license: {
        id: 19,
        code: overrides.code ?? 'tbl-prod-abcd-efgh',
        registrationUrl: 'https://bookingkuih.example/register/license',
      },
    },
  }
}

type RepositoryStub = ProductLicenseRepositoryContract & {
  deliveries: PaidOrderDeliveryInput[]
  registrations: RegisterWithLicenseInput[]
  callbackResults: { claimEventId: string; result: ClaimCallbackResult }[]
}

function repositoryStub(overrides: Partial<ProductLicenseRepositoryContract> = {}): RepositoryStub {
  const deliveries: PaidOrderDeliveryInput[] = []
  const registrations: RegisterWithLicenseInput[] = []
  const callbackResults: { claimEventId: string; result: ClaimCallbackResult }[] = []
  return {
    deliveries,
    registrations,
    callbackResults,
    recordPaidOrderDelivery: async (input) => {
      deliveries.push(input)
      return 'stored'
    },
    findUnclaimedByCode: async () => undefined,
    findClaimedByUserId: async () => undefined,
    registerWithLicense: async (input) => {
      registrations.push(input)
      return { kind: 'invalid_code' }
    },
    findDueCallbacks: async () => [],
    recordCallbackResult: async (claimEventId, result) => {
      callbackResults.push({ claimEventId, result })
    },
    ...overrides,
  }
}

function callbackRow(overrides: Partial<ClaimCallbackOutbox> = {}): ClaimCallbackOutbox {
  return {
    claimEventId: 'claim-evt-1',
    licenseCode: 'TBL-PROD-ABCD-EFGH',
    claimedAt: now,
    status: 'pending',
    attempts: 0,
    nextAttemptAt: now,
    lastStatusCode: null,
    lastError: null,
    lastAttemptAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  }
}

describe('verifyTheBrainlogicWebhookSignature', () => {
  it('accepts a valid signature over timestamp and raw body', async () => {
    const raw = '{"hello":"world"}'
    const timestamp = Math.floor(nowMs / 1000)
    const result = await verifyTheBrainlogicWebhookSignature({
      rawBody: new TextEncoder().encode(raw),
      timestamp: String(timestamp),
      signature: sign(raw, timestamp),
      secret,
      nowMs,
    })
    expect(result).toEqual({ ok: true })
  })

  it('rejects a modified body, wrong secret and malformed signature', async () => {
    const timestamp = Math.floor(nowMs / 1000)
    const validFor = '{"hello":"world"}'
    for (const input of [
      { rawBody: '{"hello":"tampered"}', signature: sign(validFor, timestamp) },
      { rawBody: validFor, signature: sign(validFor, timestamp, 'wrong-secret') },
      { rawBody: validFor, signature: 'sha256=not-hex' },
      { rawBody: validFor, signature: '' },
    ]) {
      const result = await verifyTheBrainlogicWebhookSignature({
        rawBody: new TextEncoder().encode(input.rawBody),
        timestamp: String(timestamp),
        signature: input.signature,
        secret,
        nowMs,
      })
      expect(result).toEqual({ ok: false, reason: input.signature ? 'invalid' : 'missing' })
    }
  })

  it('rejects stale and missing timestamps', async () => {
    const raw = '{}'
    const stale = Math.floor(nowMs / 1000) - 301
    await expect(verifyTheBrainlogicWebhookSignature({
      rawBody: new TextEncoder().encode(raw),
      timestamp: String(stale),
      signature: sign(raw, stale),
      secret,
      nowMs,
    })).resolves.toEqual({ ok: false, reason: 'stale' })

    await expect(verifyTheBrainlogicWebhookSignature({
      rawBody: new TextEncoder().encode(raw),
      timestamp: undefined,
      signature: sign(raw, Math.floor(nowMs / 1000)),
      secret,
      nowMs,
    })).resolves.toEqual({ ok: false, reason: 'missing' })
  })
})

describe('MarketingWebhookService', () => {
  function service(repository: RepositoryStub) {
    return new MarketingWebhookService(repository, {
      signingSecret: secret,
      expectedProductSlug: productSlug,
      now: () => now,
    })
  }

  function signedRequest(payload: unknown, options: { timestamp?: number; secret?: string } = {}) {
    const raw = JSON.stringify(payload)
    const timestamp = options.timestamp ?? Math.floor(nowMs / 1000)
    return {
      rawBody: new TextEncoder().encode(raw),
      headers: {
        timestamp: String(timestamp),
        signature: sign(raw, timestamp, options.secret ?? secret),
        delivery: (payload as { id?: string }).id,
        event: (payload as { type?: string }).type,
      },
    }
  }

  it('stores a paid order with normalized code and delivery metadata', async () => {
    const repository = repositoryStub()
    const payload = paidOrderPayload()
    const request = signedRequest(payload)

    const result = await service(repository).handle(request.rawBody, request.headers)

    expect(result).toEqual({ received: true })
    expect(repository.deliveries).toHaveLength(1)
    expect(repository.deliveries[0]).toMatchObject({
      deliveryId: 'delivery-1',
      eventType: 'product.order.paid',
      productSlug,
      orderNumber: 'ORD-20261215-ABC123',
      licenseCode: 'TBL-PROD-ABCD-EFGH',
      orderAmountMinor: 9900,
      orderPaymentMethod: 'fpx',
    })
  })

  it('reports a duplicate delivery without failing', async () => {
    const repository = repositoryStub({
      recordPaidOrderDelivery: async () => 'duplicate',
    })
    const request = signedRequest(paidOrderPayload())
    await expect(service(repository).handle(request.rawBody, request.headers))
      .resolves.toEqual({ received: true, duplicate: true })
  })

  it('verifies the signature before parsing malformed JSON', async () => {
    const rawBody = new TextEncoder().encode('{not-json')
    await expect(service(repositoryStub()).handle(rawBody, {
      timestamp: String(Math.floor(nowMs / 1000)),
      signature: 'sha256=' + '0'.repeat(64),
      delivery: 'delivery-1',
      event: 'product.order.paid',
    })).rejects.toMatchObject({ status: 401 })

    const timestamp = Math.floor(nowMs / 1000)
    await expect(service(repositoryStub()).handle(rawBody, {
      timestamp: String(timestamp),
      signature: sign('{not-json', timestamp),
      delivery: 'delivery-1',
      event: 'product.order.paid',
    })).rejects.toBeInstanceOf(HTTPException)
  })

  it('ignores unknown event types without storing a license', async () => {
    const repository = repositoryStub()
    const payload = { id: 'delivery-2', type: 'product.license.redeemed', data: {} }
    const request = signedRequest(payload)
    await expect(service(repository).handle(request.rawBody, request.headers))
      .resolves.toEqual({ received: true, ignored: true })
    expect(repository.deliveries).toHaveLength(0)
  })

  it('rejects a code for another product and malformed fields', async () => {
    const repository = repositoryStub()
    const wrongProduct = signedRequest(paidOrderPayload({ slug: 'other-product' }))
    await expect(service(repository).handle(wrongProduct.rawBody, wrongProduct.headers))
      .rejects.toBeInstanceOf(ValidationException)

    const malformed = paidOrderPayload() as { data: { order: { amountMinor?: unknown } } }
    malformed.data.order.amountMinor = '9900'
    const malformedRequest = signedRequest(malformed)
    await expect(service(repository).handle(malformedRequest.rawBody, malformedRequest.headers))
      .rejects.toBeInstanceOf(ValidationException)
    expect(repository.deliveries).toHaveLength(0)
  })

  it('normalizes license codes', () => {
    expect(normalizeLicenseCode('  tbl-prod-abcd  ')).toBe('TBL-PROD-ABCD')
  })
})

describe('ProductLicenseService', () => {
  const fakeUser = {
    id: 9,
    name: 'Peniaga Baru',
    email: 'peniaga@example.com',
    passwordHash: 'stored-hash',
    role: 'merchant' as const,
    createdAt: now,
    updatedAt: now,
  }

  function service(repository: RepositoryStub, productSlugValue = productSlug) {
    return new ProductLicenseService(
      repository,
      {
        hashPassword: async (password) => `hashed:${password}`,
        toResource: (user) => ({
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          createdAt: user.createdAt.toISOString(),
        }),
      },
      { productSlug: productSlugValue },
    )
  }

  it('claims with a normalized code, lifetime subscription data and unique claim event', async () => {
    const repository = repositoryStub({
      registerWithLicense: async (input): Promise<RegisterWithLicenseResult> => {
        repository.registrations.push(input)
        return { kind: 'registered', user: fakeUser, callback: callbackRow() }
      },
    })

    const result = await service(repository).register({
      code: '  tbl-prod-abcd-efgh  ',
      name: 'Peniaga Baru',
      email: 'peniaga@example.com',
      password: 'password123',
    })

    expect(result.user).toMatchObject({ id: 9, email: 'peniaga@example.com', role: 'merchant' })
    expect(repository.registrations).toHaveLength(1)
    expect(repository.registrations[0]).toMatchObject({
      code: 'TBL-PROD-ABCD-EFGH',
      productSlug,
      name: 'Peniaga Baru',
      email: 'peniaga@example.com',
      passwordHash: 'hashed:password123',
      slugBase: 'peniaga-baru',
    })
    expect(repository.registrations[0]!.claimEventId)
      .toMatch(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/)
    expect(repository.registrations[0]!.claimEventId).toMatch(/^claim-evt-/)
    expect(repository.registrations[0]!.claimedAt).toBeInstanceOf(Date)
  })

  it.each([
    ['invalid_code', 'code'],
    ['already_claimed', 'code'],
    ['email_taken', 'email'],
  ] as const)('maps %s to a validation error on %s', async (kind, field) => {
    const repository = repositoryStub({
      registerWithLicense: async () => ({ kind }),
    })
    await expect(service(repository).register({
      code: 'TBL-PROD-ABCD-EFGH',
      name: 'Peniaga',
      email: 'peniaga@example.com',
      password: 'password123',
    })).rejects.toMatchObject({
      status: 422,
      errors: { [field]: expect.any(Array) },
    })
  })
})

describe('ClaimCallbackService', () => {
  it('sends the exact committed claim and marks sent on HTTP 200', async () => {
    const repository = repositoryStub()
    const calls: { url: string; init: RequestInit; receiver: unknown }[] = []
    const fetcher = (async function (this: unknown, url: string | URL | Request, init?: RequestInit) {
      calls.push({ url: String(url), init: init ?? {}, receiver: this })
      return new Response(JSON.stringify({ data: { idempotent: false } }), { status: 200 })
    }) as typeof fetch

    const service = new ClaimCallbackService(repository, {
      apiUrl: 'https://thebrainlogic.com/',
      productSlug,
      productApiKey: 'product-api-key',
    }, fetcher)
    const row = callbackRow()
    await service.attempt(row)

    expect(calls).toHaveLength(1)
    expect(calls[0]!.receiver).toBe(globalThis)
    expect(calls[0]!.url).toBe('https://thebrainlogic.com/api/products/claim-callback')
    expect((calls[0]!.init.headers as Record<string, string>).Authorization)
      .toBe('Bearer product-api-key')
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({
      code: row.licenseCode,
      productSlug,
      claimEventId: row.claimEventId,
      claimedAt: row.claimedAt.toISOString(),
    })
    expect(repository.callbackResults[0]).toMatchObject({
      claimEventId: row.claimEventId,
      result: { outcome: 'sent', statusCode: 200 },
    })
  })

  it.each([
    [500, 'retry'],
    [429, 'retry'],
    [401, 'failed'],
    [403, 'failed'],
    [409, 'failed'],
    [422, 'failed'],
  ] as const)('maps HTTP %s to %s', async (status, outcome) => {
    const repository = repositoryStub()
    const fetcher = (async () => new Response('{}', { status })) as typeof fetch
    const service = new ClaimCallbackService(repository, {
      apiUrl: 'https://thebrainlogic.com',
      productSlug,
      productApiKey: 'product-api-key',
    }, fetcher)
    await service.attempt(callbackRow())
    expect(repository.callbackResults[0]?.result.outcome).toBe(outcome)
  })

  it('keeps the same event ID and retries on network failure', async () => {
    const repository = repositoryStub()
    const fetcher = (async () => {
      throw new Error('network timeout')
    }) as typeof fetch
    const service = new ClaimCallbackService(repository, {
      apiUrl: 'https://thebrainlogic.com',
      productSlug,
      productApiKey: 'product-api-key',
    }, fetcher)
    await service.attempt(callbackRow({ attempts: 2 }))
    expect(repository.callbackResults[0]).toMatchObject({
      claimEventId: 'claim-evt-1',
      result: { outcome: 'retry', statusCode: null, error: 'network timeout' },
    })
  })

  it('processes due callbacks from the outbox', async () => {
    const repository = repositoryStub({
      findDueCallbacks: async () => [callbackRow(), callbackRow({ claimEventId: 'claim-evt-2' })],
    })
    const fetcher = (async () => new Response('{}', { status: 200 })) as typeof fetch
    const count = await processDueClaimCallbacks(repository, {
      apiUrl: 'https://thebrainlogic.com',
      productSlug,
      productApiKey: 'product-api-key',
    }, { now, fetcher })

    expect(count).toBe(2)
    expect(repository.callbackResults.map((item) => item.claimEventId))
      .toEqual(['claim-evt-1', 'claim-evt-2'])
  })
})

describe('product license model exports', () => {
  it('keeps normalized code usable as a license value type', () => {
    const license = {
      code: normalizeLicenseCode('tbl-prod-abcd-efgh'),
      status: 'unclaimed',
    } as Pick<ProductLicense, 'code' | 'status'>
    expect(license).toEqual({ code: 'TBL-PROD-ABCD-EFGH', status: 'unclaimed' })
  })
})

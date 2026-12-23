import { Hono } from 'hono'
import { describe, expect, it } from 'vitest'
import app from '@/app/app'
import type { AppEnv } from '@/app/Env'
import {
  createOrderRequest,
  listOrdersRequest,
  orderIdParamRequest,
  orderPaymentParamsRequest,
  orderSummaryRequest,
  reviewOrderPaymentRequest,
  submitPaymentProofRequest,
  trackingTokenParamRequest,
  updateOrderRequest,
} from '@/app/Requests/OrderRequest'
import { registerWithLicenseRequest } from '@/app/Requests/ProductLicenseRequest'
import {
  createProductRequest,
  productIdParamRequest,
  updateProductRequest,
} from '@/app/Requests/ProductRequest'
import {
  setShopActiveRequest,
  shopIdParamRequest,
  slugParamRequest,
  updateShopRequest,
} from '@/app/Requests/ShopRequest'
import {
  assignPlanRequest,
  createPlanRequest,
  extendSubscriptionRequest,
  listMerchantsQueryRequest,
  planIdParamRequest,
  setSubscriptionStatusRequest,
  updatePlanRequest,
} from '@/app/Requests/SubscriptionRequest'
import {
  deleteAccountRequest,
  listUsersRequest,
  loginUserRequest,
  requestPasswordResetRequest,
  resetPasswordRequest,
  showUserRequest,
  storeUserRequest,
  updatePasswordRequest,
  updateProfileRequest,
} from '@/app/Requests/UserRequest'
import { rmInputValue, senFromRMInput, whatsappDigits } from '@/frontend/src/lib/api'

type ValidationErrorBody = {
  message: string
  errors: Record<string, string[]>
}

function createEnv(uploads?: { keys: string[] }): AppEnv['Bindings'] {
  return {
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
      put: async (key: string) => {
        uploads?.keys.push(key)
        return {}
      },
      head: async () => null,
      delete: async () => {},
      list: async () => ({ objects: [], truncated: false }),
    } as unknown as R2Bucket,
  }
}

function jsonRequest(body: unknown, method = 'POST'): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }
}

async function expectInvalid(res: Response, expectedFields: string[]) {
  expect(res.status).toBe(422)
  const body = await res.json<ValidationErrorBody>()
  expect(body.message).toBe('The given data was invalid.')
  for (const field of expectedFields) {
    expect(Array.isArray(body.errors[field])).toBe(true)
    expect(body.errors[field]!.length).toBeGreaterThan(0)
  }
}

function createValidatorApp() {
  const testApp = new Hono<AppEnv>()

  // User & auth forms
  testApp.post('/users', storeUserRequest, (c) => c.json({ data: c.req.valid('json') }))
  testApp.get('/users', listUsersRequest, (c) => c.json({ data: c.req.valid('query') }))
  testApp.get('/users/:id', showUserRequest, (c) => c.json({ data: c.req.valid('param') }))
  testApp.post('/login', loginUserRequest, (c) => c.json({ data: c.req.valid('json') }))
  testApp.post('/forgot-password', requestPasswordResetRequest, (c) => c.json({ data: c.req.valid('json') }))
  testApp.post('/reset-password', resetPasswordRequest, (c) => c.json({ data: c.req.valid('json') }))
  testApp.patch('/profile', updateProfileRequest, (c) => c.json({ data: c.req.valid('json') }))
  testApp.patch('/password', updatePasswordRequest, (c) => c.json({ data: c.req.valid('json') }))
  testApp.delete('/profile', deleteAccountRequest, (c) => c.json({ data: c.req.valid('json') }))

  // License registration form
  testApp.post('/licenses/register', registerWithLicenseRequest, (c) => c.json({ data: c.req.valid('json') }))

  // Shop forms
  testApp.patch('/shop', updateShopRequest, (c) => c.json({ data: c.req.valid('json') }))
  testApp.get('/shops/:slug', slugParamRequest, (c) => c.json({ data: c.req.valid('param') }))
  testApp.patch('/shops/:id/active', shopIdParamRequest, setShopActiveRequest, (c) =>
    c.json({ data: { param: c.req.valid('param'), body: c.req.valid('json') } }))

  // Product forms
  testApp.post('/products', createProductRequest, (c) => c.json({ data: c.req.valid('json') }))
  testApp.patch('/products/:id', productIdParamRequest, updateProductRequest, (c) =>
    c.json({ data: { param: c.req.valid('param'), body: c.req.valid('json') } }))

  // Order & payment forms
  testApp.post('/orders', createOrderRequest, (c) => c.json({ data: c.req.valid('json') }))
  testApp.get('/orders', listOrdersRequest, (c) => c.json({ data: c.req.valid('query') }))
  testApp.get('/orders/summary', orderSummaryRequest, (c) => c.json({ data: c.req.valid('query') }))
  testApp.patch('/orders/:id', orderIdParamRequest, updateOrderRequest, (c) =>
    c.json({ data: { param: c.req.valid('param'), body: c.req.valid('json') } }))
  testApp.patch('/orders/:id/payments/:paymentId', orderPaymentParamsRequest, reviewOrderPaymentRequest, (c) =>
    c.json({ data: { param: c.req.valid('param'), body: c.req.valid('json') } }))
  testApp.post('/orders/track/:token/payment-proof', trackingTokenParamRequest, submitPaymentProofRequest, (c) =>
    c.json({ data: { param: c.req.valid('param'), body: c.req.valid('json') } }))

  // Admin plan & subscription forms
  testApp.post('/plans', createPlanRequest, (c) => c.json({ data: c.req.valid('json') }))
  testApp.patch('/plans/:id', planIdParamRequest, updatePlanRequest, (c) =>
    c.json({ data: { param: c.req.valid('param'), body: c.req.valid('json') } }))
  testApp.post('/merchants/:id/assign-plan', shopIdParamRequest, assignPlanRequest, (c) =>
    c.json({ data: { param: c.req.valid('param'), body: c.req.valid('json') } }))
  testApp.post('/merchants/:id/extend-subscription', shopIdParamRequest, extendSubscriptionRequest, (c) =>
    c.json({ data: { param: c.req.valid('param'), body: c.req.valid('json') } }))
  testApp.patch('/merchants/:id/subscription-status', shopIdParamRequest, setSubscriptionStatusRequest, (c) =>
    c.json({ data: { param: c.req.valid('param'), body: c.req.valid('json') } }))
  testApp.get('/merchants', listMerchantsQueryRequest, (c) => c.json({ data: c.req.valid('query') }))

  return testApp
}

const vApp = createValidatorApp()

describe('public form routes via app.request()', () => {
  const env = createEnv()

  it('rejects invalid login form payloads with 422', async () => {
    const res = await app.request('http://localhost/api/auth/login', jsonRequest({
      email: 'bukan-emel',
      password: '',
    }), env)
    await expectInvalid(res, ['email', 'password'])
  })

  it('rejects invalid register form payloads with 422', async () => {
    const res = await app.request('http://localhost/api/auth/register', jsonRequest({
      name: '',
      email: 'invalid',
      password: '123',
    }), env)
    await expectInvalid(res, ['name', 'email', 'password'])
  })

  it('rejects invalid license registration form payloads with 422', async () => {
    const res = await app.request('http://localhost/api/licenses/register', jsonRequest({
      code: 'ab',
      name: '   ',
      email: 'salah',
      password: 'short',
    }), env)
    await expectInvalid(res, ['code', 'name', 'email', 'password'])
  })

  it('rejects invalid forgot-password form payloads with 422', async () => {
    const res = await app.request('http://localhost/api/auth/forgot-password', jsonRequest({
      email: 'not-an-email',
    }), env)
    await expectInvalid(res, ['email'])
  })

  it('rejects invalid reset-password form payloads with 422', async () => {
    const res = await app.request('http://localhost/api/auth/reset-password', jsonRequest({
      email: 'bad-email',
      token: 'short-token',
      password: 'password123',
      passwordConfirmation: 'password456',
    }), env)
    await expectInvalid(res, ['email', 'token', 'passwordConfirmation'])
  })

  it('rejects invalid public checkout order form payloads with 422', async () => {
    const res = await app.request('http://localhost/api/public/shops/kuih-aisyah/orders', jsonRequest({
      customerName: '',
      customerPhone: '123',
      customerEmail: 'bad-email',
      fulfillmentMethod: 'drone',
      paymentMethod: 'crypto',
      items: [],
    }), env)
    await expectInvalid(res, [
      'customerName',
      'customerPhone',
      'customerEmail',
      'fulfillmentMethod',
      'paymentMethod',
      'items',
    ])
  })

  it('rejects short tracking token and invalid payment proof form payloads with 422', async () => {
    const shortToken = await app.request('http://localhost/api/public/orders/track/short', {}, env)
    await expectInvalid(shortToken, ['token'])

    const badProof = await app.request(
      'http://localhost/api/public/orders/track/valid-tracking-token-123/payment-proof',
      jsonRequest({ paymentProofUrl: 'http://insecure.example/resit.png', amountSen: 0 }),
      env,
    )
    await expectInvalid(badProof, ['paymentProofUrl', 'amountSen'])
  })

  it('validates payment proof file upload form end-to-end', async () => {
    const uploaded = { keys: [] as string[] }
    const uploadEnv = createEnv(uploaded)

    const emptyForm = new FormData()
    const missingFile = await app.request('http://localhost/api/uploads/payment-proof', {
      method: 'POST',
      body: emptyForm,
    }, uploadEnv)
    await expectInvalid(missingFile, ['file'])

    const wrongMimeForm = new FormData()
    wrongMimeForm.append('file', new File(['hello'], 'resit.txt', { type: 'text/plain' }))
    const wrongMime = await app.request('http://localhost/api/uploads/payment-proof', {
      method: 'POST',
      body: wrongMimeForm,
    }, uploadEnv)
    await expectInvalid(wrongMime, ['file'])

    const validForm = new FormData()
    validForm.append('file', new File([new Uint8Array([137, 80, 78, 71])], 'resit.png', { type: 'image/png' }))
    const ok = await app.request('http://localhost/api/uploads/payment-proof', {
      method: 'POST',
      body: validForm,
    }, uploadEnv)
    expect(ok.status).toBe(201)
    const body = await ok.json<{ data: { key: string; url: string } }>()
    expect(body.data.key).toMatch(/^proofs\/public\/.+\.png$/)
    expect(body.data.url).toBe(`/api/uploads/${body.data.key}`)
    expect(uploaded.keys).toEqual([body.data.key])
  })

  it.each([
    ['PATCH', '/api/users/profile'],
    ['PATCH', '/api/users/password'],
    ['DELETE', '/api/users/profile'],
    ['PATCH', '/api/merchant/shop'],
    ['POST', '/api/merchant/products'],
    ['PATCH', '/api/merchant/products/1'],
    ['PATCH', '/api/merchant/orders/1'],
    ['PATCH', '/api/merchant/orders/1/payments/1'],
    ['POST', '/api/admin/plans'],
    ['PATCH', '/api/admin/plans/1'],
    ['PATCH', '/api/admin/merchants/1/shop-status'],
    ['POST', '/api/admin/merchants/1/assign-plan'],
    ['POST', '/api/admin/merchants/1/extend-subscription'],
    ['PATCH', '/api/admin/merchants/1/subscription-status'],
    ['POST', '/api/uploads/merchant'],
  ] as const)('protects %s %s from unauthenticated form submissions', async (method, path) => {
    const res = await app.request(`http://localhost${path}`, { method }, env)
    expect(res.status).toBe(401)
  })
})

describe('auth, license and profile form validators', () => {
  it('validates login and register forms (including admin create-merchant)', async () => {
    const okLogin = await vApp.request('http://test/login', jsonRequest({
      email: 'peniaga@example.com',
      password: 'secret',
    }))
    expect(okLogin.status).toBe(200)

    const okRegister = await vApp.request('http://test/users', jsonRequest({
      name: 'Aisyah',
      email: 'aisyah@example.com',
      password: 'password123',
    }))
    expect(okRegister.status).toBe(200)
    await expect(okRegister.json()).resolves.toEqual({
      data: { name: 'Aisyah', email: 'aisyah@example.com', password: 'password123' },
    })

    await expectInvalid(
      await vApp.request('http://test/users', jsonRequest({ name: '', email: 'x', password: '12' })),
      ['name', 'email', 'password'],
    )
  })

  it('trims and validates license registration form', async () => {
    const res = await vApp.request('http://test/licenses/register', jsonRequest({
      code: '  TBL-PROD-1234  ',
      name: '  Aisyah Kuih  ',
      email: '  aisyah@example.com  ',
      password: 'password123',
    }))
    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toEqual({
      data: {
        code: 'TBL-PROD-1234',
        name: 'Aisyah Kuih',
        email: 'aisyah@example.com',
        password: 'password123',
      },
    })

    await expectInvalid(
      await vApp.request('http://test/licenses/register', jsonRequest({
        code: 'x'.repeat(129),
        name: 'x'.repeat(101),
        email: 'bad',
        password: '123',
      })),
      ['code', 'name', 'email', 'password'],
    )
  })

  it('validates forgot-password and reset-password forms', async () => {
    const token = 'a'.repeat(64)
    const okForgot = await vApp.request('http://test/forgot-password', jsonRequest({
      email: 'aisyah@example.com',
    }))
    expect(okForgot.status).toBe(200)

    const okReset = await vApp.request('http://test/reset-password', jsonRequest({
      email: 'aisyah@example.com',
      token,
      password: 'password123',
      passwordConfirmation: 'password123',
    }))
    expect(okReset.status).toBe(200)

    await expectInvalid(
      await vApp.request('http://test/reset-password', jsonRequest({
        email: 'aisyah@example.com',
        token: 'Z'.repeat(64),
        password: 'password123',
        passwordConfirmation: 'different123',
      })),
      ['token', 'passwordConfirmation'],
    )
  })

  it('validates profile update, password change, delete account and user query/param schemas', async () => {
    await expectInvalid(await vApp.request('http://test/profile', jsonRequest({}, 'PATCH')), ['_request'])
    await expectInvalid(
      await vApp.request('http://test/profile', jsonRequest({ name: '', email: 'not-email' }, 'PATCH')),
      ['name', 'email'],
    )
    expect((await vApp.request('http://test/profile', jsonRequest({ name: 'Aisyah Baru' }, 'PATCH'))).status).toBe(200)
    expect((await vApp.request('http://test/profile', jsonRequest({ email: 'baru@example.com' }, 'PATCH'))).status).toBe(200)

    await expectInvalid(
      await vApp.request('http://test/password', jsonRequest({
        currentPassword: '',
        password: '123',
        passwordConfirmation: '456',
      }, 'PATCH')),
      ['currentPassword', 'password', 'passwordConfirmation'],
    )
    expect((await vApp.request('http://test/password', jsonRequest({
      currentPassword: 'old-password',
      password: 'new-password',
      passwordConfirmation: 'new-password',
    }, 'PATCH'))).status).toBe(200)

    await expectInvalid(
      await vApp.request('http://test/profile', jsonRequest({ password: '' }, 'DELETE')),
      ['password'],
    )
    expect((await vApp.request('http://test/profile', jsonRequest({ password: 'password123' }, 'DELETE'))).status).toBe(200)

    await expectInvalid(await vApp.request('http://test/users/abc'), ['id'])
    expect((await vApp.request('http://test/users/5')).status).toBe(200)

    const defaultQuery = await vApp.request('http://test/users')
    expect(defaultQuery.status).toBe(200)
    await expect(defaultQuery.json()).resolves.toEqual({ data: { page: 1, perPage: 20 } })
    await expectInvalid(await vApp.request('http://test/users?page=0&perPage=101'), ['page', 'perPage'])
  })
})

describe('merchant shop and product form validators', () => {
  it('validates shop settings form', async () => {
    await expectInvalid(await vApp.request('http://test/shop', jsonRequest({}, 'PATCH')), ['_request'])

    await expectInvalid(
      await vApp.request('http://test/shop', jsonRequest({
        name: '',
        slug: 'Bad Slug!',
        saleType: 'bundle',
        preorderClose: '21-12-2026',
        preorderReady: 'bukan-tarikh',
        deliveryFeeSen: -1,
        postageFeeSen: 200_000,
        paymentMethods: ['manual_transfer', 'duitnow_qr', 'pay_at_pickup', 'manual_transfer'],
        paymentInstallments: [50, 40],
      }, 'PATCH')),
      ['name', 'slug', 'saleType', 'preorderClose', 'preorderReady', 'deliveryFeeSen', 'postageFeeSen', 'paymentMethods', 'paymentInstallments'],
    )

    const valid = await vApp.request('http://test/shop', jsonRequest({
      name: 'Kuih Raya Aisyah',
      slug: 'kuih-raya-aisyah',
      logoUrl: '/api/uploads/merchant/1/logo.png',
      whatsappPhone: '012-3456789',
      address: 'Shah Alam, Selangor',
      bankInfo: 'Maybank 1234567890',
      duitnowQrUrl: null,
      isOrderOpen: true,
      orderCloseAt: '2026-12-31T15:00:00.000Z',
      saleType: 'preorder',
      preorderEnabled: true,
      preorderClose: '2026-12-25',
      preorderReady: '2026-12-30',
      deliveryFeeSen: 500,
      postageFeeSen: 800,
      paymentMethods: ['manual_transfer', 'duitnow_qr', 'pay_at_pickup'],
      paymentInstallments: [30, 30, 40],
    }, 'PATCH'))
    expect(valid.status).toBe(200)

    await expectInvalid(await vApp.request('http://test/shops/' + 'a'.repeat(81)), ['slug'])
    expect((await vApp.request('http://test/shops/kuih-raya-aisyah')).status).toBe(200)
  })

  it('validates create and update product forms', async () => {
    await expectInvalid(
      await vApp.request('http://test/products', jsonRequest({
        name: '',
        priceSen: 0,
        piecesPerJar: 1.5,
      })),
      ['name', 'priceSen', 'piecesPerJar'],
    )

    const created = await vApp.request('http://test/products', jsonRequest({
      name: 'Tart Nenas',
      description: 'Lembut dan rangup',
      imageUrl: '/api/uploads/merchant/1/tart.png',
      priceSen: 2800,
      piecesPerJar: 50,
      pickupEnabled: true,
      deliveryEnabled: true,
      postageEnabled: false,
      deliveryAreas: 'Shah Alam, Klang',
      isAvailable: true,
    }))
    expect(created.status).toBe(200)

    await expectInvalid(await vApp.request('http://test/products/0', jsonRequest({ name: 'Baru' }, 'PATCH')), ['id'])
    await expectInvalid(await vApp.request('http://test/products/1', jsonRequest({}, 'PATCH')), ['_request'])
    await expectInvalid(
      await vApp.request('http://test/products/1', jsonRequest({ priceSen: -100, piecesPerJar: 10_001 }, 'PATCH')),
      ['priceSen', 'piecesPerJar'],
    )

    const updated = await vApp.request('http://test/products/1', jsonRequest({
      priceSen: 3000,
      deliveryAreas: null,
      isAvailable: false,
    }, 'PATCH'))
    expect(updated.status).toBe(200)
  })
})

describe('order, tracking and payment review form validators', () => {
  it('validates storefront order checkout form', async () => {
    const valid = await vApp.request('http://test/orders', jsonRequest({
      customerName: 'Siti Aminah',
      customerPhone: '012-345 6789',
      customerEmail: 'siti@example.com',
      fulfillmentMethod: 'courier',
      deliveryAddress: 'No 12, Jalan Mawar',
      paymentMethod: 'manual_transfer',
      notes: 'Kurang manis',
      items: [{ productId: 11, quantity: 2 }],
    }))
    expect(valid.status).toBe(200)

    await expectInvalid(
      await vApp.request('http://test/orders', jsonRequest({
        customerName: 'Siti',
        customerPhone: 'abc-def-g',
        fulfillmentMethod: 'pickup',
        paymentMethod: 'pay_at_pickup',
        items: [{ productId: -1, quantity: 0 }],
      })),
      ['customerPhone', 'items.0.productId', 'items.0.quantity'],
    )
  })

  it('validates merchant order update, list and summary forms', async () => {
    await expectInvalid(await vApp.request('http://test/orders/1', jsonRequest({}, 'PATCH')), ['_request'])
    await expectInvalid(
      await vApp.request('http://test/orders/1', jsonRequest({
        paymentStatus: 'paid',
        orderStatus: 'shipped',
        amountPaidSen: -5,
      }, 'PATCH')),
      ['paymentStatus', 'orderStatus', 'amountPaidSen'],
    )

    const updated = await vApp.request('http://test/orders/1', jsonRequest({
      paymentStatus: 'deposit_paid',
      orderStatus: 'confirmed',
      amountPaidSen: 2000,
      paymentProofUrl: null,
    }, 'PATCH'))
    expect(updated.status).toBe(200)

    const defaultList = await vApp.request('http://test/orders')
    expect(defaultList.status).toBe(200)
    await expect(defaultList.json()).resolves.toEqual({ data: { page: 1, perPage: 20 } })
    await expectInvalid(await vApp.request('http://test/orders?perPage=200'), ['perPage'])
    expect((await vApp.request('http://test/orders/summary?search=Siti')).status).toBe(200)
  })

  it('validates receipt review and customer payment proof forms', async () => {
    await expectInvalid(
      await vApp.request('http://test/orders/1/payments/2', jsonRequest({
        status: 'rejected',
        rejectionReason: '   ',
      }, 'PATCH')),
      ['rejectionReason'],
    )
    await expectInvalid(
      await vApp.request('http://test/orders/bad/payments/0', jsonRequest({ status: 'approved' }, 'PATCH')),
      ['id', 'paymentId'],
    )

    const rejected = await vApp.request('http://test/orders/1/payments/2', jsonRequest({
      status: 'rejected',
      rejectionReason: '  Gambar kabur  ',
    }, 'PATCH'))
    expect(rejected.status).toBe(200)
    await expect(rejected.json()).resolves.toEqual({
      data: {
        param: { id: 1, paymentId: 2 },
        body: { status: 'rejected', rejectionReason: 'Gambar kabur' },
      },
    })

    const approved = await vApp.request('http://test/orders/1/payments/2', jsonRequest({
      status: 'approved',
    }, 'PATCH'))
    expect(approved.status).toBe(200)

    const relativeProof = await vApp.request('http://test/orders/track/token-123456/payment-proof', jsonRequest({
      paymentProofUrl: '/api/uploads/proofs/public/resit.png',
      amountSen: 2500,
    }))
    expect(relativeProof.status).toBe(200)

    const httpsProof = await vApp.request('http://test/orders/track/token-123456/payment-proof', jsonRequest({
      paymentProofUrl: 'https://cdn.example.com/resit.png',
      amountSen: 2500,
    }))
    expect(httpsProof.status).toBe(200)
  })
})

describe('admin plans and merchant management form validators', () => {
  it('validates plan create and update forms', async () => {
    await expectInvalid(
      await vApp.request('http://test/plans', jsonRequest({
        name: '',
        priceSen: -1,
        durationDays: 0,
      })),
      ['name', 'priceSen', 'durationDays'],
    )

    const freePlan = await vApp.request('http://test/plans', jsonRequest({
      name: 'Percuma',
      description: 'Pelan asas',
      priceSen: 0,
      durationDays: 30,
      isActive: true,
    }))
    expect(freePlan.status).toBe(200)

    await expectInvalid(await vApp.request('http://test/plans/1', jsonRequest({}, 'PATCH')), ['_request'])
    await expectInvalid(
      await vApp.request('http://test/plans/1', jsonRequest({ durationDays: 3651 }, 'PATCH')),
      ['durationDays'],
    )
    expect((await vApp.request('http://test/plans/1', jsonRequest({ name: 'Pro Tahunan', priceSen: 9900 }, 'PATCH'))).status).toBe(200)
  })

  it('validates shop status, assign plan, extend subscription and status forms', async () => {
    await expectInvalid(
      await vApp.request('http://test/shops/1/active', jsonRequest({ isActive: 'yes' }, 'PATCH')),
      ['isActive'],
    )
    expect((await vApp.request('http://test/shops/1/active', jsonRequest({ isActive: false }, 'PATCH'))).status).toBe(200)

    await expectInvalid(
      await vApp.request('http://test/merchants/1/assign-plan', jsonRequest({ planId: 0 })),
      ['planId'],
    )
    expect((await vApp.request('http://test/merchants/1/assign-plan', jsonRequest({ planId: 2 }))).status).toBe(200)

    await expectInvalid(
      await vApp.request('http://test/merchants/1/extend-subscription', jsonRequest({ days: 0 })),
      ['days'],
    )
    await expectInvalid(
      await vApp.request('http://test/merchants/1/extend-subscription', jsonRequest({ days: 3651 })),
      ['days'],
    )
    expect((await vApp.request('http://test/merchants/1/extend-subscription', jsonRequest({ days: 30 }))).status).toBe(200)

    await expectInvalid(
      await vApp.request('http://test/merchants/1/subscription-status', jsonRequest({ status: 'paused' }, 'PATCH')),
      ['status'],
    )
    for (const status of ['trial', 'active', 'expired', 'suspended', 'cancelled'] as const) {
      const res = await vApp.request(
        'http://test/merchants/1/subscription-status',
        jsonRequest({ status }, 'PATCH'),
      )
      expect(res.status).toBe(200)
    }

    const defaultMerchants = await vApp.request('http://test/merchants')
    expect(defaultMerchants.status).toBe(200)
    await expect(defaultMerchants.json()).resolves.toEqual({ data: { page: 1, perPage: 20 } })
    await expectInvalid(await vApp.request('http://test/merchants?page=-1&perPage=101'), ['page', 'perPage'])
  })
})

describe('frontend form input helpers', () => {
  it('converts RM form values to and from sen accurately', () => {
    expect(rmInputValue(null)).toBe('')
    expect(rmInputValue(undefined)).toBe('')
    expect(rmInputValue(0)).toBe('0.00')
    expect(rmInputValue(2850)).toBe('28.50')

    expect(senFromRMInput('28.50')).toBe(2850)
    expect(senFromRMInput('  10 ')).toBe(1000)
    expect(senFromRMInput('.5')).toBe(50)
    expect(senFromRMInput('0')).toBe(0)
    expect(senFromRMInput('')).toBeNull()
    expect(senFromRMInput('-5')).toBeNull()
    expect(senFromRMInput('abc')).toBeNull()
  })

  it('normalizes Malaysian phone numbers for WhatsApp links', () => {
    expect(whatsappDigits('012-345 6789')).toBe('60123456789')
    expect(whatsappDigits('+60 12-345 6789')).toBe('60123456789')
    expect(whatsappDigits('6581234567')).toBe('6581234567')
  })
})

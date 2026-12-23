import { describe, it, expect } from 'vitest'
import { OrderService, hashTrackingToken } from '@/app/Services/OrderService'
import { ProductService } from '@/app/Services/ProductService'
import { ShopService, slugify } from '@/app/Services/ShopService'
import { allowedFulfillmentMethods } from '@/helpers/fulfillment'
import {
  buildInstallmentSchedule,
  buildPaymentOptions,
  splitInstallmentsEvenly,
} from '@/helpers/payments'
import { StorefrontService } from '@/app/Services/StorefrontService'
import { DashboardService } from '@/app/Services/DashboardService'
import { SubscriptionService } from '@/app/Services/SubscriptionService'
import { UploadService } from '@/app/Services/UploadService'
import { ValidationException } from '@/app/Exceptions/ValidationException'
import type { ShopRepositoryContract } from '@/app/Repositories/ShopRepository'
import type { ProductRepositoryContract } from '@/app/Repositories/ProductRepository'
import type { OrderRepositoryContract } from '@/app/Repositories/OrderRepository'
import type { SubscriptionRepositoryContract, UpsertSubscriptionData } from '@/app/Repositories/SubscriptionRepository'
import type { UploadRepositoryContract } from '@/app/Repositories/UploadRepository'
import type { Shop } from '@/app/Models/Shop'
import type { Product } from '@/app/Models/Product'
import type { Order, OrderPayment } from '@/app/Models/Order'

const now = new Date('2026-12-11T10:00:00Z')
const day = 24 * 60 * 60 * 1000

function fakeShop(overrides: Partial<Shop> = {}): Shop {
  return {
    id: 1,
    ownerUserId: 7,
    name: 'Kuih by Aisyah',
    slug: 'kuihbyaisyah',
    logoUrl: null,
    whatsappPhone: '0123456789',
    address: 'Shah Alam',
    bankInfo: 'Maybank 1234',
    duitnowQrUrl: null,
    isActive: true,
    isOrderOpen: true,
    orderCloseAt: null,
    saleType: 'preorder',
    preorderEnabled: true,
    preorderClose: null,
    preorderReady: null,
    deliveryFeeSen: 500,
    postageFeeSen: 800,
    paymentMethods: ['manual_transfer', 'pay_at_pickup'],
    paymentInstallments: [100],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  }
}

function fakeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 11,
    shopId: 1,
    name: 'Tart Nenas',
    description: null,
    imageUrl: null,
    priceSen: 2800,
    piecesPerJar: 50,
    pickupEnabled: true,
    deliveryEnabled: true,
    postageEnabled: true,
    deliveryAreas: null,
    isAvailable: true,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  }
}

function shopRepo(overrides: Partial<ShopRepositoryContract> = {}): ShopRepositoryContract {
  return {
    findById: async () => fakeShop(),
    findByOwnerUserId: async () => undefined,
    findBySlug: async () => fakeShop(),
    slugExists: async () => false,
    create: async (data) => fakeShop({ ...data, id: 1, logoUrl: data.logoUrl ?? null, whatsappPhone: data.whatsappPhone ?? null, address: data.address ?? null, bankInfo: data.bankInfo ?? null, duitnowQrUrl: data.duitnowQrUrl ?? null, isActive: data.isActive ?? true, isOrderOpen: data.isOrderOpen ?? true, orderCloseAt: data.orderCloseAt ?? null, saleType: data.saleType ?? 'preorder', preorderEnabled: data.preorderEnabled ?? true, preorderClose: data.preorderClose ?? null, preorderReady: data.preorderReady ?? null, deliveryFeeSen: data.deliveryFeeSen ?? 0, postageFeeSen: data.postageFeeSen ?? 0, paymentInstallments: data.paymentInstallments ?? [100], createdAt: now, updatedAt: now }),
    update: async () => undefined,
    paginateWithOwner: async () => ({ rows: [], total: 0 }),
    ...overrides,
  }
}

function productRepo(overrides: Partial<ProductRepositoryContract> = {}): ProductRepositoryContract {
  return {
    findById: async () => fakeProduct(),
    listByShop: async () => [fakeProduct()],
    create: async (data) => fakeProduct({
      ...data,
      id: 11,
      description: data.description ?? null,
      imageUrl: data.imageUrl ?? null,
      deliveryAreas: data.deliveryAreas ?? null,
      isAvailable: data.isAvailable ?? true,
      createdAt: now,
      updatedAt: now,
    }),
    update: async () => undefined,
    delete: async () => true,
    ...overrides,
  }
}

function orderRepo(overrides: Partial<OrderRepositoryContract> = {}): OrderRepositoryContract {
  return {
    createOrderWithItems: async (order, items) => ({
      order: { ...order, id: 99, createdAt: now, updatedAt: now },
      items: items.map((item, index) => ({ ...item, id: index + 1, orderId: 99, createdAt: now })),
    }),
    findById: async () => undefined,
    findByOrderNumber: async () => undefined,
    findByTrackingTokenHash: async () => undefined,
    findItemsByOrderId: async () => [],
    findItemsByOrderIds: async () => [],
    findPaymentsByOrderId: async () => [],
    findPaymentsByOrderIds: async () => [],
    createPaymentForOrder: async () => ({ status: 'not_found' }),
    reviewPaymentForShop: async () => ({ status: 'not_found' }),
    listByShop: async () => ({ rows: [], total: 0 }),
    listSummaryRows: async () => ({ orders: [], items: [] }),
    update: async () => undefined,
    totalsByShop: async () => ({ orderCount: 0, totalSalesSen: 0, amountPaidSen: 0 }),
    topProductsByShop: async () => [],
    globalStats: async () => ({ shopCount: 0, activeShopCount: 0, orderCount: 0, totalSalesSen: 0 }),
    ...overrides,
  }
}

function subscriptionRepo(overrides: Partial<SubscriptionRepositoryContract> = {}): SubscriptionRepositoryContract {
  return {
    listPlans: async () => [],
    findPlanById: async () => undefined,
    createPlan: async (data) => ({ ...data, id: 1, description: data.description ?? null, isActive: data.isActive ?? true, createdAt: now, updatedAt: now }),
    updatePlan: async () => undefined,
    deletePlan: async () => true,
    findByShopId: async () => undefined,
    upsertForShop: async (data) => ({ ...data, planId: data.planId ?? null, id: 1, createdAt: now, updatedAt: now }),
    ...overrides,
  }
}

describe('slugify', () => {
  it('builds URL slugs from shop names', () => {
    expect(slugify('Kuih by Aisyah!')).toBe('kuih-by-aisyah')
    expect(slugify('  Dapur Mama  ')).toBe('dapur-mama')
    expect(slugify('!!!')).toBe('kedai')
  })
})

describe('ShopService.getMine', () => {
  it('creates the shop and a 14-day trial subscription on first access', async () => {
    const upserts: UpsertSubscriptionData[] = []
    const service = new ShopService(
      shopRepo(),
      subscriptionRepo({
        upsertForShop: async (data) => {
          upserts.push(data)
          return { ...data, planId: data.planId ?? null, id: 1, createdAt: now, updatedAt: now }
        },
      }),
    )

    const shop = await service.getMine({ id: 7, name: 'Kuih by Aisyah' })

    expect(shop.slug).toBe('kuih-by-aisyah')
    expect(upserts).toHaveLength(1)
    expect(upserts[0]?.status).toBe('trial')
    expect(upserts[0]!.endsAt!.getTime() - upserts[0]!.startsAt.getTime()).toBe(14 * day)
  })

  it('canAcceptOrders respects manual open/close, suspension and global pre-order settings', async () => {
    const service = new ShopService(shopRepo())
    expect(service.canAcceptOrders(fakeShop())).toBe(true)
    expect(service.canAcceptOrders(fakeShop({ isOrderOpen: false }))).toBe(false)
    expect(service.canAcceptOrders(fakeShop({ isActive: false }))).toBe(false)
    expect(service.canAcceptOrders(fakeShop({ orderCloseAt: new Date(now.getTime() - day) }), now)).toBe(false)
    expect(service.canAcceptOrders(fakeShop({ preorderEnabled: false }), now)).toBe(false)
    expect(service.canAcceptOrders(fakeShop({ preorderClose: '2026-12-10' }), now)).toBe(false)
    expect(service.canAcceptOrders(fakeShop({ preorderClose: '2026-12-12' }), now)).toBe(true)
    expect(service.canAcceptOrders(fakeShop({ saleType: 'readystock', preorderEnabled: false }), now)).toBe(true)
  })

  it('normalizes pre-order fields for readystock and validates global close/ready dates', async () => {
    const shop = fakeShop({ saleType: 'preorder', preorderEnabled: true, preorderClose: null, preorderReady: null })
    let lastUpdate: Record<string, unknown> | undefined
    const service = new ShopService(shopRepo({
      findByOwnerUserId: async () => shop,
      update: async (_id, data) => {
        lastUpdate = data
        return { ...shop, ...data }
      },
    }))

    await expect(service.updateMine({ id: 7, name: 'Kuih by Aisyah' }, {
      saleType: 'preorder',
      preorderEnabled: true,
      preorderClose: '2099-02-10',
      preorderReady: '2099-02-01',
    })).rejects.toBeInstanceOf(ValidationException)

    const updated = await service.updateMine({ id: 7, name: 'Kuih by Aisyah' }, { saleType: 'readystock' })
    expect(updated.saleType).toBe('readystock')
    expect(updated.preorderEnabled).toBe(false)
    expect(updated.preorderClose).toBeNull()
    expect(updated.preorderReady).toBeNull()
    expect(lastUpdate).toMatchObject({
      saleType: 'readystock',
      preorderEnabled: false,
      preorderClose: null,
      preorderReady: null,
    })
  })

  it('validates payment installment percentages summing to 100', async () => {
    const shop = fakeShop()
    const service = new ShopService(shopRepo({
      findByOwnerUserId: async () => shop,
      update: async (_id, data) => ({ ...shop, ...data }),
    }))

    for (const invalid of [[], [50, 40], [0, 100], Array.from({ length: 13 }, () => 1)]) {
      await expect(service.updateMine({ id: 7, name: 'Kuih by Aisyah' }, {
        paymentInstallments: invalid,
      })).rejects.toBeInstanceOf(ValidationException)
    }

    const updated = await service.updateMine({ id: 7, name: 'Kuih by Aisyah' }, {
      paymentInstallments: [30, 30, 40],
    })
    expect(updated.paymentInstallments).toEqual([30, 30, 40])
  })
})

describe('OrderService.createPublicOrder', () => {
  const input = {
    customerName: 'Siti',
    customerPhone: '0123456789',
    fulfillmentMethod: 'courier' as const,
    deliveryAddress: 'No 1, Jalan Satu',
    paymentMethod: 'manual_transfer' as const,
    items: [{ productId: 11, quantity: 2 }],
  }

  it('prices products, adds the delivery fee and returns a tracking token', async () => {
    let storedHash: string | undefined
    let storedOrder: Order | undefined
    const service = new OrderService(
      orderRepo({
        createOrderWithItems: async (order, items) => {
          storedHash = order.trackingTokenHash
          storedOrder = { ...order, id: 99, createdAt: now, updatedAt: now }
          return {
            order: storedOrder,
            items: items.map((item, index) => ({ ...item, id: index + 1, orderId: 99, createdAt: now })),
          }
        },
        findByTrackingTokenHash: async (hash) => (hash === storedHash ? storedOrder : undefined),
        findItemsByOrderId: async () => [],
      }),
      shopRepo(),
      productRepo(),
    )

    const created = await service.createPublicOrder('kuihbyaisyah', input)

    // RM28 x 2 = RM56 subtotal, plus RM8 courier fee.
    expect(created.order.subtotalSen).toBe(5600)
    expect(created.order.deliveryFeeSen).toBe(800)
    expect(created.order.totalSen).toBe(6400)
    expect(created.trackingToken.length).toBeGreaterThan(10)
    expect(await hashTrackingToken(created.trackingToken)).toBe(storedHash)

    const tracked = await service.getByTrackingIdentifier(created.trackingToken)
    expect(tracked.orderNumber).toBe(created.order.orderNumber)
    expect(tracked).not.toHaveProperty('shopId')
    expect(tracked).not.toHaveProperty('notes')
  })

  it('uses the regular price for pre-order items', async () => {
    const preorderShops = shopRepo({
      findBySlug: async () => fakeShop({ preorderReady: '2099-02-10' }),
    })
    const service = new OrderService(
      orderRepo(),
      preorderShops,
      productRepo(),
    )
    const { order } = await service.createPublicOrder('kuihbyaisyah', {
      ...input,
      items: [{ productId: 11, quantity: 3 }],
    })
    expect(order.totalSen).toBe(3 * 2800 + 800)
  })

  it('rejects orders when the global pre-order switch is off or past the close date', async () => {
    for (const changes of [
      { preorderEnabled: false },
      { preorderClose: '2000-01-01' },
    ]) {
      const service = new OrderService(
        orderRepo(),
        shopRepo({ findBySlug: async () => fakeShop({ ...changes }) }),
        productRepo(),
      )
      await expect(service.createPublicOrder('kuihbyaisyah', {
        ...input, items: [{ productId: 11, quantity: 3 }],
      })).rejects.toBeInstanceOf(ValidationException)
    }
  })

  it('shows the regular price on the storefront', async () => {
    const product = fakeProduct()
    const products = productRepo({ findById: async () => product, listByShop: async () => [product] })
    const store = new StorefrontService(shopRepo(), products)
    expect((await store.getBySlug('kuihbyaisyah')).products[0]).toMatchObject({ priceSen: 2800 })
  })

  it('applies the shop sale type globally and hides unavailable products', async () => {
    const tart = fakeProduct({ id: 11, name: 'Tart Nenas', isAvailable: true })
    const semperit = fakeProduct({ id: 12, name: 'Semperit Susu', isAvailable: true })
    const hidden = fakeProduct({ id: 13, name: 'Biskut Suji', isAvailable: false })
    const products = productRepo({
      findById: async (id) => [tart, semperit, hidden].find((product) => product.id === id),
      listByShop: async () => [tart, semperit, hidden],
    })
    const readystockShops = shopRepo({
      findBySlug: async () => fakeShop({
        saleType: 'readystock',
        preorderEnabled: false,
        preorderClose: null,
        preorderReady: null,
      }),
    })
    const store = new StorefrontService(readystockShops, products)
    const storefront = await store.getBySlug('kuihbyaisyah')
    expect(storefront.products.map((item) => item.productId)).toEqual([11, 12])
    expect(storefront.canOrder).toBe(true)

    const orderService = new OrderService(orderRepo(), readystockShops, products)
    const order = await orderService.createPublicOrder('kuihbyaisyah', {
      ...input,
      items: [
        { productId: 11, quantity: 1 },
        { productId: 12, quantity: 2 },
      ],
    })
    expect(order.order.items.map((item) => ({ productId: item.productId, saleType: item.saleType }))).toEqual([
      { productId: 11, saleType: 'readystock' },
      { productId: 12, saleType: 'readystock' },
    ])
  })

  it('rejects orders when the shop is closed', async () => {
    const service = new OrderService(
      orderRepo(),
      shopRepo({ findBySlug: async () => fakeShop({ isOrderOpen: false }) }),
      productRepo(),
    )
    await expect(service.createPublicOrder('kuihbyaisyah', input)).rejects.toBeInstanceOf(ValidationException)
  })

  it('rejects products belonging to another shop', async () => {
    const service = new OrderService(orderRepo(), shopRepo(), productRepo({ findById: async () => fakeProduct({ shopId: 2 }) }))
    await expect(service.createPublicOrder('kuihbyaisyah', input)).rejects.toBeInstanceOf(ValidationException)
  })

  it('rejects fulfillment methods disabled on any ordered product', async () => {
    const noPostage = new OrderService(orderRepo(), shopRepo(), productRepo({
      findById: async () => fakeProduct({ postageEnabled: false }),
    }))
    await expect(noPostage.createPublicOrder('kuihbyaisyah', { ...input, fulfillmentMethod: 'courier' }))
      .rejects.toBeInstanceOf(ValidationException)

    const noDelivery = new OrderService(orderRepo(), shopRepo(), productRepo({
      findById: async () => fakeProduct({ deliveryEnabled: false }),
    }))
    await expect(noDelivery.createPublicOrder('kuihbyaisyah', { ...input, fulfillmentMethod: 'cod' }))
      .rejects.toBeInstanceOf(ValidationException)

    const noPickup = new OrderService(orderRepo(), shopRepo(), productRepo({
      findById: async () => fakeProduct({ pickupEnabled: false }),
    }))
    await expect(noPickup.createPublicOrder('kuihbyaisyah', { ...input, fulfillmentMethod: 'pickup' }))
      .rejects.toBeInstanceOf(ValidationException)
  })

  it('applies separate fees for pickup, delivery and postage', async () => {
    const service = new OrderService(orderRepo(), shopRepo(), productRepo())
    const pickup = await service.createPublicOrder('kuihbyaisyah', {
      ...input, fulfillmentMethod: 'pickup', deliveryAddress: undefined,
    })
    const delivery = await service.createPublicOrder('kuihbyaisyah', { ...input, fulfillmentMethod: 'cod' })
    const postage = await service.createPublicOrder('kuihbyaisyah', { ...input, fulfillmentMethod: 'courier' })

    expect(pickup.order.deliveryFeeSen).toBe(0)
    expect(delivery.order.deliveryFeeSen).toBe(500)
    expect(postage.order.deliveryFeeSen).toBe(800)
  })
})

describe('ProductService fulfillment and delivery coverage', () => {
  it('requires at least one fulfillment method and clears deliveryAreas when delivery is disabled', async () => {
    const service = new ProductService(productRepo())
    await expect(
      service.create(1, {
        name: 'Kuih Bangkit',
        priceSen: 2000,
        piecesPerJar: 40,
        pickupEnabled: false,
        deliveryEnabled: false,
        postageEnabled: false,
      }),
    ).rejects.toBeInstanceOf(ValidationException)

    const created = await service.create(1, {
      name: 'Tart Nenas',
      priceSen: 2800,
      piecesPerJar: 50,
      deliveryEnabled: false,
      deliveryAreas: 'Shah Alam',
    })
    expect(created.deliveryAreas).toBeNull()

    const withAreas = await service.create(1, {
      name: 'Semperit',
      priceSen: 2500,
      piecesPerJar: 45,
      deliveryEnabled: true,
      deliveryAreas: '  Shah Alam, Klang  ',
    })
    expect(withAreas.deliveryAreas).toBe('Shah Alam, Klang')
  })

  it('computes common fulfillment methods across cart products', () => {
    const a = fakeProduct({ pickupEnabled: true, deliveryEnabled: true, postageEnabled: false })
    const b = fakeProduct({ pickupEnabled: true, deliveryEnabled: false, postageEnabled: true })
    expect(allowedFulfillmentMethods([a, b])).toEqual(['pickup'])
    expect(allowedFulfillmentMethods([
      fakeProduct({ pickupEnabled: true, deliveryEnabled: false, postageEnabled: false }),
      fakeProduct({ pickupEnabled: false, deliveryEnabled: false, postageEnabled: true }),
    ])).toEqual([])
  })

  it('creates and updates products without per-product sale or pre-order fields', async () => {
    const product = fakeProduct({ id: 21 })
    const service = new ProductService(productRepo({
      findById: async () => product,
      update: async (_id, data) => ({ ...product, ...data }),
    }))

    const created = await service.create(1, {
      name: 'Kuih Makmur',
      priceSen: 2600,
      piecesPerJar: 40,
    })
    expect(created).toMatchObject({ name: 'Kuih Makmur', priceSen: 2600 })

    const updated = await service.update(1, 21, { priceSen: 2700, isAvailable: false })
    expect(updated).toMatchObject({ priceSen: 2700, isAvailable: false })
  })
})

describe('OrderService.updateForShop', () => {
  const existing: Order = {
    id: 99,
    shopId: 1,
    orderNumber: 'BK-TEST1',
    trackingTokenHash: 'hash',
    customerName: 'Siti',
    customerPhone: '0123456789',
    customerEmail: null,
    fulfillmentMethod: 'pickup',
    deliveryAddress: null,
    deliveryFeeSen: 0,
    subtotalSen: 5600,
    totalSen: 5600,
    amountPaidSen: 0,
    paymentMethod: 'manual_transfer',
    paymentStatus: 'unpaid',
    orderStatus: 'received',
    source: 'online',
    paymentProofUrl: null,
    notes: null,
    createdAt: now,
    updatedAt: now,
  }

  function serviceWithOrder() {
    return new OrderService(
      orderRepo({
        findById: async () => existing,
        update: async (_id, data) => ({ ...existing, ...data }),
        findItemsByOrderId: async () => [],
      }),
      shopRepo(),
      productRepo(),
    )
  }

  it('does not reclaim released stock by reopening a cancelled order', async () => {
    const service = new OrderService(orderRepo({
      findById: async () => ({ ...existing, orderStatus: 'cancelled' }),
    }), shopRepo(), productRepo())
    await expect(service.updateForShop(1, 99, { orderStatus: 'received' })).rejects.toBeInstanceOf(ValidationException)
  })

  it('fully_paid automatically sets amount paid to the order total', async () => {
    const service = serviceWithOrder()
    const updated = await service.updateForShop(1, 99, { paymentStatus: 'fully_paid' })
    expect(updated.amountPaidSen).toBe(5600)
    expect(updated.paymentStatus).toBe('fully_paid')
  })

  it('deposit_paid requires a partial amount', async () => {
    const service = serviceWithOrder()
    await expect(service.updateForShop(1, 99, { paymentStatus: 'deposit_paid' })).rejects.toBeInstanceOf(ValidationException)
    const updated = await service.updateForShop(1, 99, { paymentStatus: 'deposit_paid', amountPaidSen: 2000 })
    expect(updated.amountPaidSen).toBe(2000)
  })

  it('rejects amount paid above the order total', async () => {
    const service = serviceWithOrder()
    await expect(service.updateForShop(1, 99, { amountPaidSen: 9999 })).rejects.toBeInstanceOf(ValidationException)
  })
})

describe('OrderService pre-order payment receipts', () => {
  const order: Order = {
    id: 99,
    shopId: 1,
    orderNumber: 'BK-PAY1',
    trackingTokenHash: 'hash',
    customerName: 'Siti',
    customerPhone: '0123456789',
    customerEmail: null,
    fulfillmentMethod: 'courier',
    deliveryAddress: 'No 1, Jalan Satu',
    deliveryFeeSen: 800,
    subtotalSen: 5600,
    totalSen: 6400,
    amountPaidSen: 0,
    paymentMethod: 'manual_transfer',
    paymentStatus: 'unpaid',
    orderStatus: 'received',
    source: 'online',
    paymentProofUrl: null,
    notes: null,
    createdAt: now,
    updatedAt: now,
  }

  const preorderItem = {
    id: 1,
    orderId: 99,
    productId: 11,
    saleType: 'preorder' as const,
    productName: 'Tart Nenas',
    piecesPerJar: 50,
    unitPriceSen: 2800,
    quantity: 2,
    lineTotalSen: 5600,
    createdAt: now,
  }

  function receipt(overrides: Partial<OrderPayment> = {}): OrderPayment {
    return {
      id: 1,
      orderId: 99,
      kind: 'deposit',
      amountSen: 2000,
      proofUrl: 'https://cdn.example.com/deposit.png',
      status: 'pending_review',
      rejectionReason: null,
      reviewedAt: null,
      createdAt: now,
      updatedAt: now,
      ...overrides,
    }
  }

  it('stores a deposit receipt and exposes payment details on tracking', async () => {
    let stored: Parameters<OrderRepositoryContract['createPaymentForOrder']>[0] | undefined
    const payment = receipt({ amountSen: 3200 })
    const installmentShop = fakeShop({ paymentInstallments: [50, 50] })
    const service = new OrderService(
      orderRepo({
        findByTrackingTokenHash: async () => order,
        findItemsByOrderId: async () => [preorderItem],
        findPaymentsByOrderId: async () => [payment],
        createPaymentForOrder: async (data) => {
          stored = data
          return {
            status: 'ok',
            payment,
            order: {
              ...order,
              paymentStatus: 'pending_review',
              paymentProofUrl: data.proofUrl,
              updatedAt: now,
            },
          }
        },
      }),
      shopRepo({ findById: async () => installmentShop }),
      productRepo(),
    )

    const tracked = await service.submitPaymentProof(
      'tracking-token',
      'https://cdn.example.com/deposit.png',
      3200,
    )

    expect(stored).toMatchObject({
      orderId: 99,
      kind: 'deposit',
      amountSen: 3200,
      proofUrl: 'https://cdn.example.com/deposit.png',
    })
    expect(tracked.paymentStatus).toBe('pending_review')
    expect(tracked.payments).toHaveLength(1)
    expect(tracked.payments[0]).toMatchObject({ kind: 'deposit', status: 'pending_review' })
    expect(tracked.paymentDetails).toMatchObject({
      shopName: 'Kuih by Aisyah',
      bankInfo: 'Maybank 1234',
      paymentInstallments: [50, 50],
    })
  })

  it('uses the balance kind for a later pre-order payment', async () => {
    let storedKind: OrderPayment['kind'] | undefined
    const deposit = receipt({ amountSen: 3200, status: 'approved', reviewedAt: now })
    const balance = receipt({
      id: 2,
      kind: 'balance',
      amountSen: 3200,
      proofUrl: 'https://cdn.example.com/balance.png',
    })
    const service = new OrderService(
      orderRepo({
        findByTrackingTokenHash: async () => ({
          ...order,
          amountPaidSen: 3200,
          paymentStatus: 'deposit_paid',
          paymentProofUrl: deposit.proofUrl,
        }),
        findItemsByOrderId: async () => [preorderItem],
        findPaymentsByOrderId: async () => [deposit, balance],
        createPaymentForOrder: async (data) => {
          storedKind = data.kind
          return {
            status: 'ok',
            payment: balance,
            order: {
              ...order,
              amountPaidSen: 3200,
              paymentStatus: 'pending_review',
              paymentProofUrl: data.proofUrl,
            },
          }
        },
      }),
      shopRepo({ findById: async () => fakeShop({ paymentInstallments: [50, 50] }) }),
      productRepo(),
    )

    const tracked = await service.submitPaymentProof(
      'tracking-token',
      'https://cdn.example.com/balance.png',
      3200,
    )

    expect(storedKind).toBe('balance')
    expect(tracked.amountPaidSen).toBe(3200)
    expect(tracked.payments.map((payment) => payment.kind)).toEqual(['deposit', 'balance'])
  })

  it('rejects amounts outside the configured installment schedule', async () => {
    const fullOnlyService = new OrderService(
      orderRepo({
        findByTrackingTokenHash: async () => order,
        findItemsByOrderId: async () => [preorderItem],
      }),
      shopRepo({ findById: async () => fakeShop({ paymentInstallments: [100] }) }),
      productRepo(),
    )
    await expect(fullOnlyService.submitPaymentProof(
      'tracking-token',
      'https://cdn.example.com/partial.png',
      3200,
    )).rejects.toBeInstanceOf(ValidationException)

    const splitService = new OrderService(
      orderRepo({
        findByTrackingTokenHash: async () => order,
        findItemsByOrderId: async () => [preorderItem],
      }),
      shopRepo({ findById: async () => fakeShop({ paymentInstallments: [50, 50] }) }),
      productRepo(),
    )
    await expect(splitService.submitPaymentProof(
      'tracking-token',
      'https://cdn.example.com/wrong-amount.png',
      2000,
    )).rejects.toBeInstanceOf(ValidationException)
  })

  it('computes exact sen installment steps and cumulative options', () => {
    expect(splitInstallmentsEvenly(3)).toEqual([33, 33, 34])
    const steps = buildInstallmentSchedule(13100, 0, [30, 30, 40])
    expect(steps.map((step) => step.amountSen)).toEqual([3930, 3930, 5240])
    expect(steps.reduce((sum, step) => sum + step.amountSen, 0)).toBe(13100)

    const firstOptions = buildPaymentOptions(13100, 0, [30, 30, 40])
    expect(firstOptions.map((option) => option.amountSen)).toEqual([3930, 7860, 13100])

    const afterFirst = buildPaymentOptions(13100, 3930, [30, 30, 40])
    expect(afterFirst.map((option) => option.amountSen)).toEqual([3930, 9170])
  })

  it('requires ready-stock orders to be paid in full', async () => {
    const service = new OrderService(
      orderRepo({
        findByTrackingTokenHash: async () => order,
        findItemsByOrderId: async () => [{ ...preorderItem, saleType: 'readystock' }],
      }),
      shopRepo({ findBySlug: async () => fakeShop({ saleType: 'readystock' }) }),
      productRepo(),
    )

    await expect(service.submitPaymentProof(
      'tracking-token',
      'https://cdn.example.com/partial.png',
      1000,
    )).rejects.toBeInstanceOf(ValidationException)
  })

  it('returns the recalculated order after a merchant approves a receipt', async () => {
    const pending = receipt({ kind: 'balance', amountSen: 4400 })
    const approved: OrderPayment = {
      ...pending,
      status: 'approved',
      reviewedAt: now,
      updatedAt: now,
    }
    const service = new OrderService(
      orderRepo({
        reviewPaymentForShop: async () => ({
          status: 'ok',
          payment: approved,
          order: {
            ...order,
            amountPaidSen: 6400,
            paymentStatus: 'fully_paid',
            paymentProofUrl: approved.proofUrl,
          },
        }),
        findItemsByOrderId: async () => [preorderItem],
        findPaymentsByOrderId: async () => [approved],
      }),
      shopRepo(),
      productRepo(),
    )

    const reviewed = await service.reviewPaymentForShop(1, 99, pending.id, 'approved', null)

    expect(reviewed.amountPaidSen).toBe(6400)
    expect(reviewed.paymentStatus).toBe('fully_paid')
    expect(reviewed.payments[0]).toMatchObject({ status: 'approved', amountSen: 4400 })
  })
})

describe('OrderService.summaryForShop', () => {
  it('aggregates totals by product and normalized customer phone', async () => {
    const baseOrder: Order = {
      id: 1,
      shopId: 1,
      orderNumber: 'BK-001',
      trackingTokenHash: 'h1',
      customerName: 'Aina',
      customerPhone: '012-345 6789',
      customerEmail: null,
      fulfillmentMethod: 'pickup',
      deliveryAddress: null,
      deliveryFeeSen: 0,
      subtotalSen: 5600,
      totalSen: 5600,
      amountPaidSen: 3000,
      paymentMethod: 'manual_transfer',
      paymentStatus: 'deposit_paid',
      orderStatus: 'confirmed',
      source: 'online',
      paymentProofUrl: null,
      notes: null,
      createdAt: now,
      updatedAt: now,
    }
    const orders: Order[] = [
      baseOrder,
      { ...baseOrder, id: 2, orderNumber: 'BK-002', trackingTokenHash: 'h2', customerPhone: '0123456789', subtotalSen: 2800, totalSen: 2800, amountPaidSen: 2800, paymentStatus: 'fully_paid' },
      { ...baseOrder, id: 3, orderNumber: 'BK-003', trackingTokenHash: 'h3', customerName: 'Zaki', customerPhone: '0198887777', subtotalSen: 5600, totalSen: 6100, deliveryFeeSen: 500, amountPaidSen: 0, paymentStatus: 'unpaid' },
    ]
    const items = [
      { id: 1, orderId: 1, productId: 11, saleType: 'preorder' as const, productName: 'Tart Nenas', piecesPerJar: 50, unitPriceSen: 2800, quantity: 2, lineTotalSen: 5600, createdAt: now },
      { id: 2, orderId: 2, productId: 11, saleType: 'preorder' as const, productName: 'Tart Nenas', piecesPerJar: 50, unitPriceSen: 2800, quantity: 1, lineTotalSen: 2800, createdAt: now },
      { id: 3, orderId: 3, productId: 11, saleType: 'preorder' as const, productName: 'Tart Nenas', piecesPerJar: 50, unitPriceSen: 2800, quantity: 2, lineTotalSen: 5600, createdAt: now },
    ]
    const service = new OrderService(
      orderRepo({ listSummaryRows: async () => ({ orders, items }) }),
      shopRepo(),
      productRepo(),
    )

    const summary = await service.summaryForShop(1, {})

    expect(summary.totals).toEqual({
      orderCount: 3,
      customerCount: 2,
      totalJars: 5,
      totalSalesSen: 14500,
      amountPaidSen: 5800,
      balanceSen: 8700,
    })
    expect(summary.byProduct).toEqual([
      { productName: 'Tart Nenas', totalJars: 5, orderCount: 3, totalSalesSen: 14000 },
    ])
    expect(summary.byCustomer).toHaveLength(2)
    expect(summary.byCustomer[0]).toMatchObject({
      customerName: 'Aina',
      orderCount: 2,
      totalJars: 3,
      totalSalesSen: 8400,
      amountPaidSen: 5800,
      balanceSen: 2600,
    })
    expect(summary.byCustomer[1]).toMatchObject({
      customerName: 'Zaki',
      orderCount: 1,
      totalJars: 2,
      totalSalesSen: 6100,
      balanceSen: 6100,
    })
  })
})

describe('DashboardService', () => {
  it('dashboard outstanding = sales - paid', async () => {
    const service = new DashboardService(
      orderRepo({
        totalsByShop: async () => ({ orderCount: 185, totalSalesSen: 1845000, amountPaidSen: 1520000 }),
        topProductsByShop: async () => [{ productName: 'Tart Nenas', orderedJars: 250 }],
      }),
    )
    const dashboard = await service.merchantDashboard(1)
    expect(dashboard.outstandingSen).toBe(325000)
    expect(dashboard.topProducts[0]?.productName).toBe('Tart Nenas')
  })
})

describe('SubscriptionService.assignPlanToShop', () => {
  it('activates the subscription for the plan duration', async () => {
    let captured: UpsertSubscriptionData | undefined
    const service = new SubscriptionService(
      subscriptionRepo({
        findPlanById: async () => ({
          id: 5,
          name: 'Pro',
          description: null,
          priceSen: 5000,
          durationDays: 30,
          isActive: true,
          createdAt: now,
          updatedAt: now,
        }),
        upsertForShop: async (data) => {
          captured = data
          return { ...data, planId: data.planId ?? null, id: 1, createdAt: now, updatedAt: now }
        },
      }),
    )

    const result = await service.assignPlanToShop(1, 5)

    expect(result.status).toBe('active')
    expect(result.planName).toBe('Pro')
    expect(captured!.endsAt!.getTime() - captured!.startsAt.getTime()).toBe(30 * day)
  })
})

describe('UploadService', () => {
  const puts: { key: string; contentType: string }[] = []
  const repo: UploadRepositoryContract = {
    put: async (key, _data, contentType) => {
      puts.push({ key, contentType })
    },
    get: async () => undefined,
  }

  it('accepts png images and builds a scoped key', async () => {
    const service = new UploadService(repo)
    const file = new File([new Uint8Array([1, 2, 3])], 'tart.png', { type: 'image/png' })
    const result = await service.uploadImage(file, 'merchant', '7')
    expect(result.key).toMatch(/^merchant\/7\/.+\.png$/)
    expect(result.url).toBe(`/api/uploads/${result.key}`)
    expect(puts).toHaveLength(1)
  })

  it('rejects non-image and oversized files', async () => {
    const service = new UploadService(repo)
    const textFile = new File(['hello'], 'note.txt', { type: 'text/plain' })
    await expect(service.uploadImage(textFile, 'merchant', '7')).rejects.toBeInstanceOf(ValidationException)

    const bigFile = new File([new Uint8Array(6 * 1024 * 1024)], 'big.png', { type: 'image/png' })
    await expect(service.uploadImage(bigFile, 'proofs', 'public')).rejects.toBeInstanceOf(ValidationException)
  })
})

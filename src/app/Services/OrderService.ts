import { FULFILLMENT_LABELS, fulfillmentFeeSen, productSupportsFulfillment } from '@/helpers/fulfillment'
import {
  buildPaymentOptions,
  effectiveInstallmentPercentages,
  normalizePaymentInstallments,
} from '@/helpers/payments'
import { preorderOpen, productOpenForOrder } from '@/helpers/sales'
import type {
  ProductCheck,
  NewOrderData,
  NewOrderItemData,
  OrderListFilters,
  OrderRepositoryContract,
  OrderSummaryFilters,
} from '@/app/Repositories/OrderRepository'
import type { ProductRepositoryContract } from '@/app/Repositories/ProductRepository'
import { ProductChangedError } from '@/app/Exceptions/ProductChangedError'
import { NotFoundException } from '@/app/Exceptions/NotFoundException'
import { ValidationException } from '@/app/Exceptions/ValidationException'
import type {
  FulfillmentMethod,
  Order,
  OrderItem,
  OrderPayment,
  OrderPaymentKind,
  OrderResource,
  PaymentMethod,
  PaymentStatus,
  PublicOrderPaymentDetails,
  PublicOrderResource,
} from '@/app/Models/Order'
import type { Shop } from '@/app/Models/Shop'

export type CreateOrderItemInput = {
  productId: number
  quantity: number
}

export type CreateOrderInput = {
  customerName: string
  customerPhone: string
  customerEmail?: string | null
  fulfillmentMethod: FulfillmentMethod
  deliveryAddress?: string | null
  paymentMethod: PaymentMethod
  notes?: string | null
  items: CreateOrderItemInput[]
}

export type UpdateOrderInput = {
  paymentStatus?: PaymentStatus
  orderStatus?: Order['orderStatus']
  amountPaidSen?: number
  paymentProofUrl?: string | null
}

export type CreatedOrder = { order: OrderResource; trackingToken: string }

export type OrderSummaryByProduct = {
  productName: string
  totalJars: number
  orderCount: number
  totalSalesSen: number
}

export type OrderSummaryByCustomer = {
  customerKey: string
  customerName: string
  customerPhone: string
  orderCount: number
  totalJars: number
  totalSalesSen: number
  amountPaidSen: number
  balanceSen: number
  items: { productName: string; quantity: number }[]
}

export type OrderSummaryResource = {
  totals: {
    orderCount: number
    customerCount: number
    totalJars: number
    totalSalesSen: number
    amountPaidSen: number
    balanceSen: number
  }
  byProduct: OrderSummaryByProduct[]
  byCustomer: OrderSummaryByCustomer[]
}

export async function hashTrackingToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24))
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

export class OrderService {
  constructor(
    private orderRepository: OrderRepositoryContract,
    private shopRepository: import('@/app/Repositories/ShopRepository').ShopRepositoryContract,
    private productRepository: ProductRepositoryContract,
  ) {}

  toResource(order: Order, items: OrderItem[], payments: OrderPayment[] = []): OrderResource {
    return {
      id: order.id,
      shopId: order.shopId,
      orderNumber: order.orderNumber,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      customerEmail: order.customerEmail,
      fulfillmentMethod: order.fulfillmentMethod,
      deliveryAddress: order.deliveryAddress,
      deliveryFeeSen: order.deliveryFeeSen,
      subtotalSen: order.subtotalSen,
      totalSen: order.totalSen,
      amountPaidSen: order.amountPaidSen,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      orderStatus: order.orderStatus,
      source: order.source,
      paymentProofUrl: order.paymentProofUrl,
      notes: order.notes,
      items: items.map((item) => ({
        id: item.id,
        productId: item.productId,
        saleType: item.saleType,
        productName: item.productName,
        piecesPerJar: item.piecesPerJar,
        unitPriceSen: item.unitPriceSen,
        quantity: item.quantity,
        lineTotalSen: item.lineTotalSen,
      })),
      payments: payments.map((payment) => this.toPaymentResource(payment)),
      createdAt: order.createdAt.toISOString(),
      updatedAt: order.updatedAt.toISOString(),
    }
  }

  toPaymentResource(payment: OrderPayment) {
    return {
      id: payment.id,
      kind: payment.kind,
      amountSen: payment.amountSen,
      proofUrl: payment.proofUrl,
      status: payment.status,
      rejectionReason: payment.rejectionReason,
      reviewedAt: payment.reviewedAt?.toISOString() ?? null,
      createdAt: payment.createdAt.toISOString(),
    }
  }

  toPublicResource(
    order: Order,
    items: OrderItem[],
    payments: OrderPayment[] = [],
    paymentDetails: PublicOrderPaymentDetails | null = null,
  ): PublicOrderResource {
    const { shopId: _shopId, notes: _notes, source: _source, customerEmail: _email, ...rest } =
      this.toResource(order, items, payments)
    return { ...rest, paymentDetails }
  }

  async createPublicOrder(slug: string, input: CreateOrderInput): Promise<CreatedOrder> {
    const shop = await this.shopRepository.findBySlug(slug)
    if (!shop || !shop.isActive) throw new NotFoundException('Shop')
    if (!shop.isOrderOpen || (shop.orderCloseAt && shop.orderCloseAt.getTime() <= Date.now())) {
      throw new ValidationException({ shop: ['This shop is closed for orders.'] })
    }
    if (shop.saleType === 'preorder' && !preorderOpen(shop)) {
      throw new ValidationException({ shop: ['Tempahan Pre-Order sedang ditutup untuk kedai ini.'] })
    }
    return this.createOrder(shop, input)
  }

  private async createOrder(
    shop: Shop,
    input: CreateOrderInput,
  ): Promise<CreatedOrder> {
    this.assertFulfillmentDetails(input)
    if (shop.paymentMethods.length > 0 && !shop.paymentMethods.includes(input.paymentMethod)) {
      throw new ValidationException({ paymentMethod: ['This payment method is not offered by this shop.'] })
    }

    const resolvedItems: NewOrderItemData[] = []
    const productChecksById = new Map<number, ProductCheck>()
    let subtotalSen = 0

    for (const item of input.items) {
      const product = await this.productRepository.findById(item.productId)
      if (!product || product.shopId !== shop.id || !product.isAvailable) {
        throw new ValidationException({ items: ['One of the selected products is not available.'] })
      }
      if (!productSupportsFulfillment(product, input.fulfillmentMethod)) {
        throw new ValidationException({
          fulfillmentMethod: [`${product.name} tidak menyokong kaedah ${FULFILLMENT_LABELS[input.fulfillmentMethod]}.`],
        })
      }

      if (!productOpenForOrder(product, shop)) {
        throw new ValidationException({ items: ['Tempahan ditutup untuk ' + product.name] })
      }

      const unitPriceSen = product.priceSen
      const lineTotalSen = unitPriceSen * item.quantity
      subtotalSen += lineTotalSen

      resolvedItems.push({
        productId: product.id,
        saleType: shop.saleType,
        productName: product.name,
        piecesPerJar: product.piecesPerJar,
        unitPriceSen,
        quantity: item.quantity,
        lineTotalSen,
      })

      productChecksById.set(product.id, {
        productId: product.id,
        updatedAt: product.updatedAt,
        productName: product.name,
      })
    }

    const deliveryFeeSen = fulfillmentFeeSen(shop, input.fulfillmentMethod)
    const trackingToken = randomToken()
    const orderNumber = await this.generateOrderNumber()

    const orderData: NewOrderData = {
      shopId: shop.id,
      orderNumber,
      trackingTokenHash: await hashTrackingToken(trackingToken),
      customerName: input.customerName,
      customerPhone: input.customerPhone,
      customerEmail: input.customerEmail ?? null,
      fulfillmentMethod: input.fulfillmentMethod,
      deliveryAddress: input.deliveryAddress ?? null,
      deliveryFeeSen,
      subtotalSen,
      totalSen: subtotalSen + deliveryFeeSen,
      amountPaidSen: 0,
      paymentMethod: input.paymentMethod,
      paymentStatus: 'unpaid',
      orderStatus: 'received',
      source: 'online',
      paymentProofUrl: null,
      notes: input.notes ?? null,
    }

    try {
      const created = await this.orderRepository.createOrderWithItems(
        orderData,
        resolvedItems,
        [...productChecksById.values()],
      )
      return { order: this.toResource(created.order, created.items), trackingToken }
    } catch (error) {
      if (error instanceof ProductChangedError) {
        throw new ValidationException({ items: [error.message] })
      }
      throw error
    }
  }

  /**
   * Resolves the order behind a tracking link: the order number shown to the
   * customer (BK-…) or a legacy tracking token.
   */
  private async findOrderByIdentifier(identifier: string) {
    const orderNumber = identifier.trim().toUpperCase()
    if (orderNumber.startsWith('BK-')) {
      return this.orderRepository.findByOrderNumber(orderNumber)
    }
    return this.orderRepository.findByTrackingTokenHash(await hashTrackingToken(identifier))
  }

  async getByTrackingIdentifier(identifier: string): Promise<PublicOrderResource> {
    const order = await this.findOrderByIdentifier(identifier)
    if (!order) throw new NotFoundException('Order')
    return this.publicOrderFor(order)
  }

  async submitPaymentProof(
    identifier: string,
    paymentProofUrl: string,
    amountSen: number,
  ): Promise<PublicOrderResource> {
    const order = await this.findOrderByIdentifier(identifier)
    if (!order) throw new NotFoundException('Order')

    const [items, shop] = await Promise.all([
      this.orderRepository.findItemsByOrderId(order.id),
      this.shopRepository.findById(order.shopId),
    ])
    const outstandingSen = Math.max(0, order.totalSen - order.amountPaidSen)
    if (!Number.isInteger(amountSen) || amountSen <= 0) {
      throw new ValidationException({ amountSen: ['Sila masukkan jumlah bayaran yang sah.'] })
    }
    if (amountSen > outstandingSen) {
      throw new ValidationException({
        amountSen: [`Jumlah bayaran tidak boleh melebihi baki ${this.formatSen(outstandingSen)}.`],
      })
    }

    const isPreorder = items.some((item) => item.saleType === 'preorder')
    const schedule = effectiveInstallmentPercentages(isPreorder, shop?.paymentInstallments)
    const allowedOptions = buildPaymentOptions(order.totalSen, order.amountPaidSen, schedule)
    const matchedOption = allowedOptions.find((option) => option.amountSen === amountSen)

    if (!matchedOption) {
      if (!isPreorder || schedule.length === 1) {
        throw new ValidationException({
          amountSen: [
            !isPreorder
              ? 'Tempahan ready stock mesti dibayar penuh.'
              : `Tempahan ini memerlukan bayaran penuh ${this.formatSen(outstandingSen)}.`,
          ],
        })
      }
      const allowedList = allowedOptions.map((option) => this.formatSen(option.amountSen)).join(', ')
      throw new ValidationException({
        amountSen: [`Sila pilih jumlah mengikut jadual bayaran kedai: ${allowedList}.`],
      })
    }

    let kind: OrderPaymentKind = 'full'
    if (isPreorder && schedule.length > 1) {
      if (order.amountPaidSen > 0) kind = 'balance'
      else if (amountSen < outstandingSen) kind = 'deposit'
    }

    const result = await this.orderRepository.createPaymentForOrder({
      orderId: order.id,
      kind,
      amountSen,
      proofUrl: paymentProofUrl,
    })

    if (result.status === 'not_found') throw new NotFoundException('Order')
    if (result.status === 'exceeds_balance') {
      throw new ValidationException({
        amountSen: [`Jumlah bayaran tidak boleh melebihi baki ${this.formatSen(result.outstandingSen)}.`],
      })
    }
    if (result.status === 'unavailable') {
      const messages = {
        pending_review: 'Bukti bayaran sebelum ini masih menunggu semakan peniaga.',
        fully_paid: 'Tempahan ini telah dibayar penuh.',
        refunded: 'Bayaran untuk tempahan ini telah direfund.',
        cancelled: 'Tempahan ini telah dibatalkan.',
      }
      throw new ValidationException({ payment: [messages[result.reason]] })
    }

    return this.publicOrderFor(result.order)
  }

  private async publicOrderFor(order: Order): Promise<PublicOrderResource> {
    const [items, payments, shop] = await Promise.all([
      this.orderRepository.findItemsByOrderId(order.id),
      this.orderRepository.findPaymentsByOrderId(order.id),
      this.shopRepository.findById(order.shopId),
    ])
    const paymentDetails: PublicOrderPaymentDetails | null = shop
      ? {
          shopName: shop.name,
          whatsappPhone: shop.whatsappPhone,
          bankInfo: shop.bankInfo,
          duitnowQrUrl: shop.duitnowQrUrl,
          paymentInstallments: normalizePaymentInstallments(shop.paymentInstallments),
        }
      : null
    return this.toPublicResource(order, items, payments, paymentDetails)
  }

  private formatSen(sen: number): string {
    return `RM${(sen / 100).toFixed(2)}`
  }

  async listForShop(
    shopId: number,
    filters: OrderListFilters,
  ): Promise<{ data: OrderResource[]; meta: { total: number; page: number; perPage: number } }> {
    const result = await this.orderRepository.listByShop(shopId, filters)
    const orderIds = result.rows.map((row) => row.id)
    const [items, payments] = await Promise.all([
      this.orderRepository.findItemsByOrderIds(orderIds),
      this.orderRepository.findPaymentsByOrderIds(orderIds),
    ])
    const itemsByOrder = new Map<number, OrderItem[]>()
    for (const item of items) {
      const list = itemsByOrder.get(item.orderId) ?? []
      list.push(item)
      itemsByOrder.set(item.orderId, list)
    }
    const paymentsByOrder = new Map<number, OrderPayment[]>()
    for (const payment of payments) {
      const list = paymentsByOrder.get(payment.orderId) ?? []
      list.push(payment)
      paymentsByOrder.set(payment.orderId, list)
    }
    return {
      data: result.rows.map((row) => this.toResource(
        row,
        itemsByOrder.get(row.id) ?? [],
        paymentsByOrder.get(row.id) ?? [],
      )),
      meta: { total: result.total, page: filters.page, perPage: filters.perPage },
    }
  }

  async summaryForShop(shopId: number, filters: OrderSummaryFilters): Promise<OrderSummaryResource> {
    const { orders, items } = await this.orderRepository.listSummaryRows(shopId, filters)
    const itemsByOrder = new Map<number, OrderItem[]>()
    for (const item of items) {
      const list = itemsByOrder.get(item.orderId) ?? []
      list.push(item)
      itemsByOrder.set(item.orderId, list)
    }

    const productMap = new Map<string, {
      productName: string
      totalJars: number
      orderIds: Set<number>
      totalSalesSen: number
    }>()

    const customerMap = new Map<string, {
      customerKey: string
      customerName: string
      customerPhone: string
      orderCount: number
      totalJars: number
      totalSalesSen: number
      amountPaidSen: number
      itemMap: Map<string, { productName: string; quantity: number }>
    }>()

    let totalJars = 0
    let totalSalesSen = 0
    let amountPaidSen = 0

    for (const order of orders) {
      const orderItems = itemsByOrder.get(order.id) ?? []
      totalSalesSen += order.totalSen
      amountPaidSen += order.amountPaidSen

      const normalizedPhone = order.customerPhone.replace(/\D/g, '')
      const customerKey = normalizedPhone || order.customerPhone.trim().toLowerCase()
      let customer = customerMap.get(customerKey)
      if (!customer) {
        customer = {
          customerKey,
          customerName: order.customerName,
          customerPhone: order.customerPhone,
          orderCount: 0,
          totalJars: 0,
          totalSalesSen: 0,
          amountPaidSen: 0,
          itemMap: new Map(),
        }
        customerMap.set(customerKey, customer)
      }
      customer.orderCount += 1
      customer.totalSalesSen += order.totalSen
      customer.amountPaidSen += order.amountPaidSen

      for (const item of orderItems) {
        totalJars += item.quantity
        customer.totalJars += item.quantity

        const itemKey = item.productName
        const prod = productMap.get(itemKey)
        if (prod) {
          prod.totalJars += item.quantity
          prod.orderIds.add(order.id)
          prod.totalSalesSen += item.lineTotalSen
        } else {
          productMap.set(itemKey, {
            productName: item.productName,
            totalJars: item.quantity,
            orderIds: new Set([order.id]),
            totalSalesSen: item.lineTotalSen,
          })
        }

        const custItem = customer.itemMap.get(itemKey)
        if (custItem) {
          custItem.quantity += item.quantity
        } else {
          customer.itemMap.set(itemKey, {
            productName: item.productName,
            quantity: item.quantity,
          })
        }
      }
    }

    const byProduct: OrderSummaryByProduct[] = [...productMap.values()]
      .map(({ orderIds, ...rest }) => ({ ...rest, orderCount: orderIds.size }))
      .sort((a, b) => b.totalJars - a.totalJars || a.productName.localeCompare(b.productName, 'ms'))

    const byCustomer: OrderSummaryByCustomer[] = [...customerMap.values()]
      .map(({ itemMap, ...rest }) => ({
        ...rest,
        balanceSen: rest.totalSalesSen - rest.amountPaidSen,
        items: [...itemMap.values()].sort((a, b) => b.quantity - a.quantity || a.productName.localeCompare(b.productName, 'ms')),
      }))
      .sort((a, b) => b.totalSalesSen - a.totalSalesSen || b.totalJars - a.totalJars)

    return {
      totals: {
        orderCount: orders.length,
        customerCount: byCustomer.length,
        totalJars,
        totalSalesSen,
        amountPaidSen,
        balanceSen: totalSalesSen - amountPaidSen,
      },
      byProduct,
      byCustomer,
    }
  }

  async getForShop(shopId: number, id: number): Promise<OrderResource> {
    const order = await this.orderRepository.findById(id)
    if (!order || order.shopId !== shopId) throw new NotFoundException('Order')
    const [items, payments] = await Promise.all([
      this.orderRepository.findItemsByOrderId(order.id),
      this.orderRepository.findPaymentsByOrderId(order.id),
    ])
    return this.toResource(order, items, payments)
  }

  async reviewPaymentForShop(
    shopId: number,
    orderId: number,
    paymentId: number,
    status: 'approved' | 'rejected',
    rejectionReason: string | null,
  ): Promise<OrderResource> {
    const result = await this.orderRepository.reviewPaymentForShop(shopId, orderId, paymentId, {
      status,
      rejectionReason: status === 'rejected' ? rejectionReason : null,
    })

    if (result.status === 'not_found') throw new NotFoundException('Payment')
    if (result.status === 'refunded') {
      throw new ValidationException({ payment: ['Bayaran untuk tempahan ini telah direfund.'] })
    }
    if (result.status === 'invalid_amount') {
      throw new ValidationException({
        payment: ['Jumlah bayaran sedia ada tidak sepadan dengan resit yang diluluskan.'],
      })
    }
    if (result.status === 'exceeds_balance') {
      throw new ValidationException({
        payment: [`Jumlah resit melebihi baki ${this.formatSen(result.outstandingSen)}.`],
      })
    }

    const [items, payments] = await Promise.all([
      this.orderRepository.findItemsByOrderId(orderId),
      this.orderRepository.findPaymentsByOrderId(orderId),
    ])
    return this.toResource(result.order, items, payments)
  }

  async updateForShop(shopId: number, id: number, data: UpdateOrderInput): Promise<OrderResource> {
    const existing = await this.orderRepository.findById(id)
    if (!existing || existing.shopId !== shopId) throw new NotFoundException('Order')

    if (existing.orderStatus === 'cancelled' && data.orderStatus && data.orderStatus !== 'cancelled') {
      throw new ValidationException({ orderStatus: ['Tempahan telah dibatalkan. Sila buat tempahan baharu.'] })
    }
    const paymentStatus = data.paymentStatus ?? existing.paymentStatus
    let amountPaidSen = data.amountPaidSen ?? existing.amountPaidSen

    if (paymentStatus === 'fully_paid' && data.amountPaidSen === undefined) {
      amountPaidSen = existing.totalSen
    }
    if (paymentStatus === 'unpaid' && data.amountPaidSen === undefined && data.paymentStatus !== undefined) {
      amountPaidSen = 0
    }
    if (amountPaidSen < 0 || amountPaidSen > existing.totalSen) {
      throw new ValidationException({ amountPaidSen: ['Amount paid cannot exceed the order total.'] })
    }
    if (paymentStatus === 'deposit_paid' && (amountPaidSen <= 0 || amountPaidSen >= existing.totalSen)) {
      throw new ValidationException({ amountPaidSen: ['Deposit must be more than RM0 and less than the order total.'] })
    }
    if (paymentStatus === 'fully_paid' && amountPaidSen !== existing.totalSen) {
      throw new ValidationException({ amountPaidSen: ['Fully paid orders must have the full amount paid.'] })
    }

    const updated = await this.orderRepository.update(id, {
      paymentStatus,
      ...(data.orderStatus && { orderStatus: data.orderStatus }),
      amountPaidSen,
      paymentProofUrl: data.paymentProofUrl ?? existing.paymentProofUrl,
    })
    if (!updated) throw new NotFoundException('Order')
    const [items, payments] = await Promise.all([
      this.orderRepository.findItemsByOrderId(updated.id),
      this.orderRepository.findPaymentsByOrderId(updated.id),
    ])
    return this.toResource(updated, items, payments)
  }

  private assertFulfillmentDetails(input: CreateOrderInput): void {
    if (input.fulfillmentMethod !== 'pickup' && !input.deliveryAddress) {
      throw new ValidationException({ deliveryAddress: ['Please enter the delivery address.'] })
    }
  }

  private async generateOrderNumber(): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const suffix = Math.random().toString(36).slice(2, 8).toUpperCase()
      const orderNumber = `BK-${suffix}`
      const existing = await this.orderRepository.findByOrderNumber(orderNumber)
      if (!existing) return orderNumber
    }
    return `BK-${Date.now().toString(36).toUpperCase()}`
  }
}

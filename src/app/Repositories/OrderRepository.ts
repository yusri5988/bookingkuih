import { productOpenForOrder } from '@/helpers/sales'
import { and, asc, count, desc, eq, ilike, inArray, ne, or } from 'drizzle-orm'
import type { Database } from '@/database/client'
import { orderItems, orderPayments, orders, products, shops } from '@/database/schema'
import type { Order, OrderItem, OrderPayment } from '@/app/Models/Order'
import { ProductChangedError } from '@/app/Exceptions/ProductChangedError'

export type NewOrderData = Omit<Order, 'id' | 'createdAt' | 'updatedAt'>
export type NewOrderItemData = Omit<OrderItem, 'id' | 'orderId' | 'createdAt'>
export type NewOrderPaymentData = Pick<
  OrderPayment,
  'orderId' | 'kind' | 'amountSen' | 'proofUrl'
>
export type OrderPaymentReviewData = {
  status: Extract<OrderPayment['status'], 'approved' | 'rejected'>
  rejectionReason: string | null
}

export type PaymentSubmissionResult =
  | { status: 'ok'; payment: OrderPayment; order: Order }
  | { status: 'not_found' }
  | {
      status: 'unavailable'
      reason: 'pending_review' | 'fully_paid' | 'refunded' | 'cancelled'
    }
  | { status: 'exceeds_balance'; outstandingSen: number }

export type PaymentReviewResult =
  | { status: 'ok'; payment: OrderPayment; order: Order }
  | { status: 'not_found' }
  | { status: 'refunded' }
  | { status: 'invalid_amount' }
  | { status: 'exceeds_balance'; outstandingSen: number }

export type ProductCheck = {
  updatedAt: Date
  productId: number
  productName: string
}

export type OrderSummaryFilters = {
  search?: string
}

export type OrderListFilters = OrderSummaryFilters & {
  page: number
  perPage: number
}

export type ShopOrderTotals = { orderCount: number; totalSalesSen: number; amountPaidSen: number }

export type TopProductRow = { productName: string; orderedJars: number }

export type GlobalStats = {
  shopCount: number
  activeShopCount: number
  orderCount: number
  totalSalesSen: number
}

function paymentStatusFor(
  amountPaidSen: number,
  totalSen: number,
  pendingCount: number,
): Order['paymentStatus'] {
  if (amountPaidSen >= totalSen) return 'fully_paid'
  if (pendingCount > 0) return 'pending_review'
  if (amountPaidSen > 0) return 'deposit_paid'
  return 'unpaid'
}

export interface OrderRepositoryContract {
  createOrderWithItems(
    order: NewOrderData,
    items: NewOrderItemData[],
    productChecks: ProductCheck[],
  ): Promise<{ order: Order; items: OrderItem[] }>
  findById(id: number): Promise<Order | undefined>
  findByOrderNumber(orderNumber: string): Promise<Order | undefined>
  findByTrackingTokenHash(hash: string): Promise<Order | undefined>
  findItemsByOrderId(orderId: number): Promise<OrderItem[]>
  findItemsByOrderIds(orderIds: number[]): Promise<OrderItem[]>
  findPaymentsByOrderId(orderId: number): Promise<OrderPayment[]>
  findPaymentsByOrderIds(orderIds: number[]): Promise<OrderPayment[]>
  createPaymentForOrder(data: NewOrderPaymentData): Promise<PaymentSubmissionResult>
  reviewPaymentForShop(
    shopId: number,
    orderId: number,
    paymentId: number,
    review: OrderPaymentReviewData,
  ): Promise<PaymentReviewResult>
  listByShop(shopId: number, filters: OrderListFilters): Promise<{ rows: Order[]; total: number }>
  listSummaryRows(shopId: number, filters: OrderSummaryFilters): Promise<{ orders: Order[]; items: OrderItem[] }>
  update(id: number, data: Partial<NewOrderData>): Promise<Order | undefined>
  totalsByShop(shopId: number): Promise<ShopOrderTotals>
  topProductsByShop(shopId: number, limit: number): Promise<TopProductRow[]>
  globalStats(): Promise<GlobalStats>
}

export class OrderRepository implements OrderRepositoryContract {
  constructor(private db: Database) {}

  async createOrderWithItems(
    order: NewOrderData,
    items: NewOrderItemData[],
    productChecks: ProductCheck[],
  ): Promise<{ order: Order; items: OrderItem[] }> {
    return this.db.transaction(async (tx) => {
      const [shop] = await tx.select().from(shops).where(eq(shops.id, order.shopId)).limit(1)
      if (!shop || !shop.isActive) {
        throw new ProductChangedError('Kedai')
      }
      for (const check of [...productChecks].sort((a, b) => a.productId - b.productId)) {
        const [product] = await tx.select().from(products).where(eq(products.id, check.productId)).for('update')
        if (!product || !product.isAvailable || product.shopId !== order.shopId) {
          throw new ProductChangedError(check.productName)
        }
        if (!productOpenForOrder(product, shop) || product.updatedAt.getTime() !== check.updatedAt.getTime()) {
          throw new ProductChangedError(check.productName)
        }
      }

      const [inserted] = await tx.insert(orders).values(order).returning()
      if (!inserted) throw new Error('Order insert returned no row.')
      const insertedItems = items.length > 0
        ? await tx.insert(orderItems).values(items.map((item) => ({ ...item, orderId: inserted.id }))).returning()
        : []
      return { order: inserted, items: insertedItems }
    })
  }

  async findById(id: number): Promise<Order | undefined> {
    const [row] = await this.db.select().from(orders).where(eq(orders.id, id)).limit(1)
    return row
  }

  async findByOrderNumber(orderNumber: string): Promise<Order | undefined> {
    const [row] = await this.db.select().from(orders).where(eq(orders.orderNumber, orderNumber)).limit(1)
    return row
  }

  async findByTrackingTokenHash(hash: string): Promise<Order | undefined> {
    const [row] = await this.db.select().from(orders).where(eq(orders.trackingTokenHash, hash)).limit(1)
    return row
  }

  async findItemsByOrderId(orderId: number): Promise<OrderItem[]> {
    return this.db.select().from(orderItems).where(eq(orderItems.orderId, orderId)).orderBy(asc(orderItems.id))
  }

  async findItemsByOrderIds(orderIds: number[]): Promise<OrderItem[]> {
    if (orderIds.length === 0) return []
    const rows = await this.db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds))
    return rows
  }

  async findPaymentsByOrderId(orderId: number): Promise<OrderPayment[]> {
    return this.db
      .select()
      .from(orderPayments)
      .where(eq(orderPayments.orderId, orderId))
      .orderBy(asc(orderPayments.createdAt), asc(orderPayments.id))
  }

  async findPaymentsByOrderIds(orderIds: number[]): Promise<OrderPayment[]> {
    if (orderIds.length === 0) return []
    return this.db
      .select()
      .from(orderPayments)
      .where(inArray(orderPayments.orderId, orderIds))
      .orderBy(asc(orderPayments.orderId), asc(orderPayments.createdAt), asc(orderPayments.id))
  }

  async createPaymentForOrder(data: NewOrderPaymentData): Promise<PaymentSubmissionResult> {
    return this.db.transaction(async (tx) => {
      const [order] = await tx.select().from(orders).where(eq(orders.id, data.orderId)).for('update')
      if (!order) return { status: 'not_found' }

      if (order.orderStatus === 'cancelled') return { status: 'unavailable', reason: 'cancelled' }
      if (order.paymentStatus === 'refunded') return { status: 'unavailable', reason: 'refunded' }
      if (order.paymentStatus === 'pending_review') {
        return { status: 'unavailable', reason: 'pending_review' }
      }
      if (order.paymentStatus === 'fully_paid') return { status: 'unavailable', reason: 'fully_paid' }

      const outstandingSen = Math.max(0, order.totalSen - order.amountPaidSen)
      if (outstandingSen === 0) return { status: 'unavailable', reason: 'fully_paid' }
      if (data.amountSen > outstandingSen) {
        return { status: 'exceeds_balance', outstandingSen }
      }

      const [payment] = await tx.insert(orderPayments).values({
        orderId: data.orderId,
        kind: data.kind,
        amountSen: data.amountSen,
        proofUrl: data.proofUrl,
        status: 'pending_review',
        rejectionReason: null,
      }).returning()
      if (!payment) throw new Error('Order payment insert returned no row.')

      const [updated] = await tx
        .update(orders)
        .set({ paymentStatus: 'pending_review', updatedAt: new Date() })
        .where(eq(orders.id, order.id))
        .returning()
      if (!updated) throw new Error('Order payment update returned no row.')

      return { status: 'ok', payment, order: updated }
    })
  }

  async reviewPaymentForShop(
    shopId: number,
    orderId: number,
    paymentId: number,
    review: OrderPaymentReviewData,
  ): Promise<PaymentReviewResult> {
    return this.db.transaction(async (tx) => {
      const [order] = await tx
        .select()
        .from(orders)
        .where(and(eq(orders.id, orderId), eq(orders.shopId, shopId)))
        .for('update')
      if (!order) return { status: 'not_found' }
      if (order.paymentStatus === 'refunded') return { status: 'refunded' }

      const [payment] = await tx
        .select()
        .from(orderPayments)
        .where(and(eq(orderPayments.id, paymentId), eq(orderPayments.orderId, order.id)))
        .for('update')
      if (!payment) return { status: 'not_found' }

      const baseAmountSen = order.amountPaidSen
        - (payment.status === 'approved' ? payment.amountSen : 0)
      if (baseAmountSen < 0) return { status: 'invalid_amount' }

      const reviewedAmountSen = review.status === 'approved'
        ? baseAmountSen + payment.amountSen
        : baseAmountSen
      if (reviewedAmountSen > order.totalSen) {
        return {
          status: 'exceeds_balance',
          outstandingSen: Math.max(0, order.totalSen - baseAmountSen),
        }
      }

      const now = new Date()
      const [reviewed] = await tx
        .update(orderPayments)
        .set({
          status: review.status,
          rejectionReason: review.status === 'rejected' ? review.rejectionReason : null,
          reviewedAt: now,
          updatedAt: now,
        })
        .where(eq(orderPayments.id, payment.id))
        .returning()
      if (!reviewed) throw new Error('Order payment review returned no row.')

      const [pending] = await tx
        .select({ total: count() })
        .from(orderPayments)
        .where(and(eq(orderPayments.orderId, order.id), eq(orderPayments.status, 'pending_review')))
      const pendingCount = pending?.total ?? 0
      const paymentStatus = paymentStatusFor(reviewedAmountSen, order.totalSen, pendingCount)

      const [updated] = await tx
        .update(orders)
        .set({
          amountPaidSen: reviewedAmountSen,
          paymentStatus,
          updatedAt: now,
        })
        .where(eq(orders.id, order.id))
        .returning()
      if (!updated) throw new Error('Order review update returned no row.')

      return { status: 'ok', payment: reviewed, order: updated }
    })
  }

  async listByShop(shopId: number, filters: OrderListFilters): Promise<{ rows: Order[]; total: number }> {
    const where = this.filterWhere(shopId, filters, false)
    const offset = (filters.page - 1) * filters.perPage
    const [rows, totals] = await Promise.all([
      this.db.select().from(orders).where(where).orderBy(desc(orders.createdAt)).limit(filters.perPage).offset(offset),
      this.db.select({ total: count() }).from(orders).where(where),
    ])
    return { rows, total: totals[0]?.total ?? 0 }
  }

  async listSummaryRows(shopId: number, filters: OrderSummaryFilters): Promise<{ orders: Order[]; items: OrderItem[] }> {
    const where = this.filterWhere(shopId, filters, true)
    const orderRows = await this.db.select().from(orders).where(where).orderBy(desc(orders.createdAt))
    const itemRows = await this.findItemsByOrderIds(orderRows.map((row) => row.id))
    return { orders: orderRows, items: itemRows }
  }

  private filterWhere(shopId: number, filters: OrderSummaryFilters, excludeCancelledByDefault: boolean) {
    const conditions = [eq(orders.shopId, shopId)]
    if (excludeCancelledByDefault) {
      conditions.push(ne(orders.orderStatus, 'cancelled'))
    }
    if (filters.search) {
      const term = `%${filters.search}%`
      conditions.push(or(
        ilike(orders.customerName, term),
        ilike(orders.customerPhone, term),
        ilike(orders.orderNumber, term),
      )!)
    }
    return and(...conditions)
  }

  async update(id: number, data: Partial<NewOrderData>): Promise<Order | undefined> {
    const [row] = await this.db
      .update(orders)
      .set({ ...data, updatedAt: new Date() })
      .where(and(eq(orders.id, id), data.orderStatus && data.orderStatus !== 'cancelled'
        ? ne(orders.orderStatus, 'cancelled') : undefined))
      .returning()
    return row
  }

  async totalsByShop(shopId: number): Promise<ShopOrderTotals> {
    const conditions = [eq(orders.shopId, shopId), ne(orders.orderStatus, 'cancelled')]
    const rows = await this.db
      .select({ totalSen: orders.totalSen, amountPaidSen: orders.amountPaidSen })
      .from(orders)
      .where(and(...conditions))
    return {
      orderCount: rows.length,
      totalSalesSen: rows.reduce((sum, row) => sum + row.totalSen, 0),
      amountPaidSen: rows.reduce((sum, row) => sum + row.amountPaidSen, 0),
    }
  }

  async topProductsByShop(shopId: number, limit: number): Promise<TopProductRow[]> {
    const conditions = [eq(orders.shopId, shopId), ne(orders.orderStatus, 'cancelled')]
    const rows = await this.db
      .select({ productName: orderItems.productName, quantity: orderItems.quantity })
      .from(orderItems)
      .innerJoin(orders, eq(orderItems.orderId, orders.id))
      .where(and(...conditions))

    const grouped = new Map<string, number>()
    for (const row of rows) grouped.set(row.productName, (grouped.get(row.productName) ?? 0) + row.quantity)
    return [...grouped.entries()]
      .map(([productName, orderedJars]) => ({ productName, orderedJars }))
      .sort((a, b) => b.orderedJars - a.orderedJars)
      .slice(0, limit)
  }

  async globalStats(): Promise<GlobalStats> {
    const [shopTotals, activeTotals, orderTotals, salesRows] = await Promise.all([
      this.db.select({ total: count() }).from(shops),
      this.db.select({ total: count() }).from(shops).where(eq(shops.isActive, true)),
      this.db.select({ total: count() }).from(orders),
      this.db.select({ totalSen: orders.totalSen }).from(orders).where(ne(orders.orderStatus, 'cancelled')),
    ])
    return {
      shopCount: shopTotals[0]?.total ?? 0,
      activeShopCount: activeTotals[0]?.total ?? 0,
      orderCount: orderTotals[0]?.total ?? 0,
      totalSalesSen: salesRows.reduce((sum, row) => sum + row.totalSen, 0),
    }
  }
}

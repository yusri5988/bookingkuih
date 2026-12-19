import { productOpenForOrder } from '@/helpers/sales'
import { and, asc, count, desc, eq, ilike, inArray, ne, or } from 'drizzle-orm'
import type { Database } from '@/database/client'
import { orderItems, orders, products, shops } from '@/database/schema'
import type { Order, OrderItem } from '@/app/Models/Order'
import { ProductChangedError } from '@/app/Exceptions/ProductChangedError'

export type NewOrderData = Omit<Order, 'id' | 'createdAt' | 'updatedAt'>
export type NewOrderItemData = Omit<OrderItem, 'id' | 'orderId' | 'createdAt'>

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

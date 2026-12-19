import type { OrderItemRow, OrderRow } from '@/database/schema'
import type { SaleType } from '@/helpers/sales'

export type Order = OrderRow
export type OrderItem = OrderItemRow

export type PaymentStatus = Order['paymentStatus']
export type OrderStatus = Order['orderStatus']
export type PaymentMethod = Order['paymentMethod']
export type FulfillmentMethod = Order['fulfillmentMethod']

export type OrderItemResource = {
  id: number
  productId: number | null
  saleType: SaleType
  productName: string
  piecesPerJar: number
  unitPriceSen: number
  quantity: number
  lineTotalSen: number
}

export type OrderResource = {
  id: number
  shopId: number
  orderNumber: string
  customerName: string
  customerPhone: string
  customerEmail: string | null
  fulfillmentMethod: FulfillmentMethod
  deliveryAddress: string | null
  pickupDate: string | null
  pickupSlot: string | null
  deliveryFeeSen: number
  subtotalSen: number
  totalSen: number
  amountPaidSen: number
  paymentMethod: PaymentMethod
  paymentStatus: PaymentStatus
  orderStatus: OrderStatus
  source: Order['source']
  paymentProofUrl: string | null
  notes: string | null
  items: OrderItemResource[]
  createdAt: string
  updatedAt: string
}

/** Tracking view for customers (no login) — internal ids/notes stripped. */
export type PublicOrderResource = Omit<OrderResource, 'shopId' | 'notes' | 'source' | 'customerEmail'>

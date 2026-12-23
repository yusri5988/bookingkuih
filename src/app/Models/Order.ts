import type { OrderItemRow, OrderPaymentRow, OrderRow } from '@/database/schema'
import type { SaleType } from '@/helpers/sales'

export type Order = OrderRow
export type OrderItem = OrderItemRow
export type OrderPayment = OrderPaymentRow

export type PaymentStatus = Order['paymentStatus']
export type OrderStatus = Order['orderStatus']
export type PaymentMethod = Order['paymentMethod']
export type FulfillmentMethod = Order['fulfillmentMethod']
export type OrderPaymentKind = OrderPayment['kind']
export type OrderPaymentStatus = OrderPayment['status']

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

/** A single customer payment receipt, kept for deposit and balance payments. */
export type OrderPaymentResource = {
  id: number
  kind: OrderPaymentKind
  amountSen: number
  proofUrl: string
  status: OrderPaymentStatus
  rejectionReason: string | null
  reviewedAt: string | null
  createdAt: string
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
  payments: OrderPaymentResource[]
  createdAt: string
  updatedAt: string
}

export type PublicOrderPaymentDetails = {
  shopName: string
  whatsappPhone: string | null
  bankInfo: string | null
  duitnowQrUrl: string | null
  paymentInstallments: number[]
}

/** Tracking view for customers (no login) — internal ids/notes stripped. */
export type PublicOrderResource = Omit<OrderResource, 'shopId' | 'notes' | 'source' | 'customerEmail'> & {
  paymentDetails: PublicOrderPaymentDetails | null
}
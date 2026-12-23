import { z } from 'zod'
import { requestValidator } from '@/app/Requests/RequestValidator'
import { paymentMethodSchema } from '@/app/Requests/ShopRequest'

const phoneSchema = z.string().min(7).max(20).refine(
  (value) => value.replace(/\D/g, '').length >= 7,
  { message: 'Please enter a valid phone number.' },
)

export const createOrderRequest = requestValidator('json', z.object({
  customerName: z.string().min(1).max(120),
  customerPhone: phoneSchema,
  customerEmail: z.string().email().nullable().optional(),
  fulfillmentMethod: z.enum(['pickup', 'cod', 'courier']),
  deliveryAddress: z.string().max(500).nullable().optional(),
  paymentMethod: paymentMethodSchema,
  notes: z.string().max(1000).nullable().optional(),
  items: z.array(z.object({
    productId: z.number().int().positive(),
    quantity: z.number().int().positive().max(100_000),
  })).min(1).max(100),
}))

export const updateOrderRequest = requestValidator('json', z.object({
  paymentStatus: z.enum(['unpaid', 'deposit_paid', 'pending_review', 'fully_paid', 'refunded']).optional(),
  orderStatus: z.enum(['received', 'confirmed', 'preparing', 'ready_for_pickup', 'out_for_delivery', 'completed', 'cancelled']).optional(),
  amountPaidSen: z.number().int().min(0).max(100_000_000).optional(),
  paymentProofUrl: z.string().max(500).nullable().optional(),
}).refine((value) => Object.keys(value).length > 0, {
  message: 'At least one order field is required.',
}))

export const listOrdersRequest = requestValidator('query', z.object({
  page: z.coerce.number().int().positive().default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().max(100).optional(),
}))

export const orderSummaryRequest = requestValidator('query', z.object({
  search: z.string().max(100).optional(),
}))

export const orderIdParamRequest = requestValidator('param', z.object({
  id: z.coerce.number().int().positive(),
}))

export const orderPaymentParamsRequest = requestValidator('param', z.object({
  id: z.coerce.number().int().positive(),
  paymentId: z.coerce.number().int().positive(),
}))

export const reviewOrderPaymentRequest = requestValidator('json', z.object({
  status: z.enum(['approved', 'rejected']),
  rejectionReason: z.string().trim().max(500).nullable().optional(),
}).refine(
  (value) => value.status !== 'rejected' || Boolean(value.rejectionReason?.trim()),
  { message: 'Sila nyatakan sebab resit ditolak.', path: ['rejectionReason'] },
))

export const trackingTokenParamRequest = requestValidator('param', z.object({
  // The order number shown to the customer (BK-…) or a legacy tracking token.
  token: z.string().min(3).max(200),
}))

export const submitPaymentProofRequest = requestValidator('json', z.object({
  paymentProofUrl: z.string().min(1).max(500).refine(
    (value) => value.startsWith('/') || value.startsWith('https://'),
    { message: 'Invalid payment proof URL.' },
  ),
  amountSen: z.number().int().positive().max(100_000_000),
}))

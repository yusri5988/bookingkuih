import { z } from 'zod'
import { requestValidator } from '@/app/Requests/RequestValidator'
import { isValidPaymentInstallments, MAX_PAYMENT_INSTALLMENTS } from '@/helpers/payments'

export const paymentMethodSchema = z.enum([
  'manual_transfer',
  'duitnow_qr',
  'pay_at_pickup',
])

export const updateShopRequest = requestValidator('json', z.object({
  name: z.string().min(1).max(120).optional(),
  slug: z.string().min(3).max(50).regex(/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers and dashes.').optional(),
  logoUrl: z.string().max(500).nullable().optional(),
  whatsappPhone: z.string().max(20).nullable().optional(),
  address: z.string().max(500).nullable().optional(),
  bankInfo: z.string().max(1000).nullable().optional(),
  duitnowQrUrl: z.string().max(500).nullable().optional(),
  isOrderOpen: z.boolean().optional(),
  orderCloseAt: z.coerce.date().nullable().optional(),
  saleType: z.enum(['preorder', 'readystock']).optional(),
  preorderEnabled: z.boolean().optional(),
  preorderClose: z.iso.date().nullable().optional(),
  preorderReady: z.iso.date().nullable().optional(),
  deliveryFeeSen: z.number().int().min(0).max(100_000).optional(),
  postageFeeSen: z.number().int().min(0).max(100_000).optional(),
  paymentMethods: z.array(paymentMethodSchema).max(3).optional(),
  paymentInstallments: z
    .array(z.number().int().min(1).max(100))
    .min(1)
    .max(MAX_PAYMENT_INSTALLMENTS)
    .refine(isValidPaymentInstallments, {
      message: 'Jumlah peratus bayaran mesti tepat 100%.',
    })
    .optional(),
}).refine((value) => Object.keys(value).length > 0, {
  message: 'At least one shop field is required.',
}))

export const slugParamRequest = requestValidator('param', z.object({
  slug: z.string().min(1).max(80),
}))

export const setShopActiveRequest = requestValidator('json', z.object({
  isActive: z.boolean(),
}))

export const shopIdParamRequest = requestValidator('param', z.object({
  id: z.coerce.number().int().positive(),
}))

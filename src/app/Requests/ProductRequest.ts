import { z } from 'zod'
import { requestValidator } from '@/app/Requests/RequestValidator'

const fulfillment = {
  pickupEnabled: z.boolean().optional(),
  deliveryEnabled: z.boolean().optional(),
  postageEnabled: z.boolean().optional(),
  deliveryAreas: z.string().max(500).nullable().optional(),
}

export const createProductRequest = requestValidator('json', z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(2000).nullable().optional(),
  imageUrl: z.string().max(500).nullable().optional(),
  priceSen: z.number().int().positive().max(10_000_000),
  piecesPerJar: z.number().int().positive().max(10_000),
  ...fulfillment,
  isAvailable: z.boolean().optional(),
}))

export const updateProductRequest = requestValidator('json', z.object({
  name: z.string().min(1).max(120).optional(),
  description: z.string().max(2000).nullable().optional(),
  imageUrl: z.string().max(500).nullable().optional(),
  priceSen: z.number().int().positive().max(10_000_000).optional(),
  piecesPerJar: z.number().int().positive().max(10_000).optional(),
  ...fulfillment,
  isAvailable: z.boolean().optional(),
}).refine((value) => Object.keys(value).length > 0, {
  message: 'At least one product field is required.',
}))

export const productIdParamRequest = requestValidator('param', z.object({
  id: z.coerce.number().int().positive(),
}))

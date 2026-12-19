import { z } from 'zod'
import { requestValidator } from '@/app/Requests/RequestValidator'

export const createPlanRequest = requestValidator('json', z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(1000).nullable().optional(),
  priceSen: z.number().int().min(0).max(100_000_000),
  durationDays: z.number().int().positive().max(3650),
  isActive: z.boolean().optional(),
}))

export const updatePlanRequest = requestValidator('json', z.object({
  name: z.string().min(1).max(120).optional(),
  description: z.string().max(1000).nullable().optional(),
  priceSen: z.number().int().min(0).max(100_000_000).optional(),
  durationDays: z.number().int().positive().max(3650).optional(),
  isActive: z.boolean().optional(),
}).refine((value) => Object.keys(value).length > 0, {
  message: 'At least one plan field is required.',
}))

export const planIdParamRequest = requestValidator('param', z.object({
  id: z.coerce.number().int().positive(),
}))

export const assignPlanRequest = requestValidator('json', z.object({
  planId: z.number().int().positive(),
}))

export const extendSubscriptionRequest = requestValidator('json', z.object({
  days: z.number().int().positive().max(3650),
}))

export const setSubscriptionStatusRequest = requestValidator('json', z.object({
  status: z.enum(['trial', 'active', 'expired', 'suspended', 'cancelled']),
}))

export const listMerchantsQueryRequest = requestValidator('query', z.object({
  page: z.coerce.number().int().positive().default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(20),
}))

import type { MerchantSubscriptionRow, SubscriptionPlanRow } from '@/database/schema'

export type SubscriptionPlan = SubscriptionPlanRow
export type MerchantSubscription = MerchantSubscriptionRow

export type SubscriptionPlanResource = {
  id: number
  name: string
  description: string | null
  priceSen: number
  durationDays: number
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export type MerchantSubscriptionResource = {
  id: number
  shopId: number
  planId: number | null
  planName: string | null
  status: MerchantSubscription['status']
  startsAt: string
  endsAt: string | null
  createdAt: string
  updatedAt: string
}

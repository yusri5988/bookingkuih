import type { MerchantSubscriptionRow, SubscriptionPlanRow } from '@/database/schema'
import type { LicenseOrderSummary } from '@/app/Models/ProductLicense'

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
  /** Populated when the shop owner activated via a TheBrainlogic license code. */
  license?: LicenseOrderSummary | null
  createdAt: string
  updatedAt: string
}

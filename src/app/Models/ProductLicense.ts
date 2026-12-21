import type {
  ClaimCallbackOutboxRow,
  ProductLicenseDeliveryRow,
  ProductLicenseRow,
} from '@/database/schema'

export type ProductLicense = ProductLicenseRow
export type ProductLicenseDelivery = ProductLicenseDeliveryRow
export type ClaimCallbackOutbox = ClaimCallbackOutboxRow

export type ProductLicenseStatus = ProductLicense['status']
export type ClaimCallbackStatus = ClaimCallbackOutbox['status']

export const PRODUCT_LICENSE_STATUSES: ProductLicenseStatus[] = ['unclaimed', 'claimed']
export const CLAIM_CALLBACK_STATUSES: ClaimCallbackStatus[] = ['pending', 'sent', 'failed']

export type LicenseOrderKind = 'paid' | 'free'

export type LicenseOrderSummary = {
  kind: LicenseOrderKind
  orderNumber: string | null
  orderAmountMinor: number
  orderPaymentMethod: string
  claimedAt: string | null
}

/**
 * Distinguishes paid orders from RM0 / `free` affiliate-registration orders
 * received through TheBrainlogic's `product.order.paid` webhook.
 */
export function classifyLicenseOrder(input: {
  orderAmountMinor: number
  orderPaymentMethod: string
}): LicenseOrderKind {
  if (input.orderAmountMinor <= 0) return 'free'
  if (input.orderPaymentMethod.trim().toLowerCase() === 'free') return 'free'
  return 'paid'
}

export function toLicenseOrderSummary(license: ProductLicense): LicenseOrderSummary {
  return {
    kind: classifyLicenseOrder(license),
    orderNumber: license.orderNumber,
    orderAmountMinor: license.orderAmountMinor,
    orderPaymentMethod: license.orderPaymentMethod,
    claimedAt: license.claimedAt?.toISOString() ?? null,
  }
}

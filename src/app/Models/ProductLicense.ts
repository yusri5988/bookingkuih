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

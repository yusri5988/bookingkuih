import type { ShopRow } from '@/database/schema'
import type { SaleType } from '@/helpers/sales'

export type Shop = ShopRow

export type ShopResource = {
  id: number
  ownerUserId: number
  name: string
  slug: string
  logoUrl: string | null
  whatsappPhone: string | null
  address: string | null
  bankInfo: string | null
  duitnowQrUrl: string | null
  isActive: boolean
  isOrderOpen: boolean
  orderCloseAt: string | null
  saleType: SaleType
  preorderEnabled: boolean
  preorderClose: string | null
  preorderReady: string | null
  deliveryFeeSen: number
  postageFeeSen: number
  paymentMethods: string[]
  paymentInstallments: number[]
  createdAt: string
  updatedAt: string
}

/** Public storefront shape — no owner/internal fields. */
export type PublicShopResource = Omit<ShopResource, 'ownerUserId' | 'createdAt' | 'updatedAt'>

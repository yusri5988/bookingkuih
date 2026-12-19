import type { ProductRow } from '@/database/schema'

export type Product = ProductRow

export type ProductResource = {
  id: number
  shopId: number
  name: string
  description: string | null
  imageUrl: string | null
  priceSen: number
  piecesPerJar: number
  pickupEnabled: boolean
  deliveryEnabled: boolean
  postageEnabled: boolean
  deliveryAreas: string | null
  isAvailable: boolean
  createdAt: string
  updatedAt: string
}

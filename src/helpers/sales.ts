export type SaleType = 'preorder' | 'readystock'

export const SALE_TYPE_LABELS: Record<SaleType, string> = {
  preorder: 'Pre-Order',
  readystock: 'Ready Stock',
}

export function todayMalaysia(now = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kuala_Lumpur' }).format(now)
}

export function preorderOpen(
  shop: { preorderEnabled: boolean; preorderClose: string | null },
  now = new Date(),
): boolean {
  return shop.preorderEnabled && (!shop.preorderClose || todayMalaysia(now) <= shop.preorderClose)
}

export function productVisibleInStorefront(product: { isAvailable: boolean }): boolean {
  return product.isAvailable
}

export function productOpenForOrder(
  product: { isAvailable: boolean },
  shop: { saleType: SaleType; preorderEnabled: boolean; preorderClose: string | null },
  now = new Date(),
): boolean {
  if (!product.isAvailable) return false
  if (shop.saleType === 'readystock') return true
  return preorderOpen(shop, now)
}

export type FulfillmentMethod = 'pickup' | 'cod' | 'courier'

export type ProductFulfillment = {
  pickupEnabled: boolean
  deliveryEnabled: boolean
  postageEnabled: boolean
  deliveryAreas: string | null
}

export const FULFILLMENT_METHODS: readonly FulfillmentMethod[] = ['pickup', 'cod', 'courier']

export const FULFILLMENT_LABELS: Record<FulfillmentMethod, string> = {
  pickup: 'Pick Up',
  cod: 'Delivery',
  courier: 'Postage',
}

export function productSupportsFulfillment(
  product: Pick<ProductFulfillment, 'pickupEnabled' | 'deliveryEnabled' | 'postageEnabled'>,
  method: FulfillmentMethod,
): boolean {
  if (method === 'pickup') return product.pickupEnabled
  if (method === 'cod') return product.deliveryEnabled
  return product.postageEnabled
}

export function allowedFulfillmentMethods(
  products: Pick<ProductFulfillment, 'pickupEnabled' | 'deliveryEnabled' | 'postageEnabled'>[],
): FulfillmentMethod[] {
  if (products.length === 0) return [...FULFILLMENT_METHODS]
  return FULFILLMENT_METHODS.filter((method) =>
    products.every((product) => productSupportsFulfillment(product, method)),
  )
}

export function fulfillmentFeeSen(
  shop: { deliveryFeeSen: number; postageFeeSen: number },
  method: FulfillmentMethod,
): number {
  if (method === 'pickup') return 0
  if (method === 'cod') return shop.deliveryFeeSen
  return shop.postageFeeSen
}

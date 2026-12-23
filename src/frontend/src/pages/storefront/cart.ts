import type { CartLine } from './ProductCard'

export function cartKey(slug: string): string {
  return `bk_cart_v2_${slug}`
}

export function loadCart(slug: string): Record<string, CartLine> {
  try {
    const raw = localStorage.getItem(cartKey(slug))
    if (!raw) return {}
    const parsed = JSON.parse(raw) as { items?: Record<string, { quantity?: number }> }
    const items: Record<string, CartLine> = {}
    for (const [key, value] of Object.entries(parsed.items ?? {})) {
      if (key.endsWith(':ready')) continue
      const id = key.endsWith(':preorder') ? key.slice(0, -':preorder'.length) : key
      if (
        /^\d+$/.test(id)
        && value
        && typeof value.quantity === 'number'
        && Number.isInteger(value.quantity)
        && value.quantity > 0
      ) {
        items[id] = { quantity: value.quantity }
      }
    }
    return items
  } catch {
    return {}
  }
}

export function saveCart(slug: string, cart: Record<string, CartLine>): void {
  localStorage.setItem(cartKey(slug), JSON.stringify({ items: cart }))
}

export function clearCart(slug: string): void {
  localStorage.removeItem(cartKey(slug))
}

export function formatDateDMY(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate)
  if (!match) return isoDate
  return `${match[3]}-${match[2]}-${match[1]}`
}

export function shopBasePath(slug: string, pathname: string): string {
  const encoded = encodeURIComponent(slug)
  return pathname.startsWith('/s/') ? `/s/${encoded}` : `/${encoded}`
}

import type { ShopRepositoryContract, UpdateShopData } from '@/app/Repositories/ShopRepository'
import type { SubscriptionRepositoryContract } from '@/app/Repositories/SubscriptionRepository'
import { DuplicateShopSlugError } from '@/app/Exceptions/DuplicateShopSlugError'
import { NotFoundException } from '@/app/Exceptions/NotFoundException'
import { ValidationException } from '@/app/Exceptions/ValidationException'
import type { PublicShopResource, Shop, ShopResource } from '@/app/Models/Shop'
import {
  DEFAULT_PAYMENT_INSTALLMENTS,
  isValidPaymentInstallments,
  normalizePaymentInstallments,
} from '@/helpers/payments'
import { preorderOpen } from '@/helpers/sales'

export const DEFAULT_PAYMENT_METHODS = ['manual_transfer', 'duitnow_qr', 'pay_at_pickup']
export const TRIAL_DAYS = 14
export const RESERVED_SHOP_SLUGS = new Set([
  'api',
  'assets',
  'health',
  'login',
  'register',
  'forgot-password',
  'reset-password',
  'dashboard',
  'profile',
  'merchant',
  'admin',
  'track',
  's',
  'www',
  'robots',
  'sitemap',
  'favicon',
])

export function isReservedShopSlug(slug: string): boolean {
  return RESERVED_SHOP_SLUGS.has(slug.toLowerCase())
}

export function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '')
  return slug || 'kedai'
}

export class ShopService {
  constructor(
    private shopRepository: ShopRepositoryContract,
    private subscriptionRepository?: SubscriptionRepositoryContract,
  ) {}

  toResource(shop: Shop): ShopResource {
    return {
      id: shop.id,
      ownerUserId: shop.ownerUserId,
      name: shop.name,
      slug: shop.slug,
      logoUrl: shop.logoUrl,
      whatsappPhone: shop.whatsappPhone,
      address: shop.address,
      bankInfo: shop.bankInfo,
      duitnowQrUrl: shop.duitnowQrUrl,
      isActive: shop.isActive,
      isOrderOpen: shop.isOrderOpen,
      orderCloseAt: shop.orderCloseAt?.toISOString() ?? null,
      saleType: shop.saleType,
      preorderEnabled: shop.preorderEnabled,
      preorderClose: shop.preorderClose,
      preorderReady: shop.preorderReady,
      deliveryFeeSen: shop.deliveryFeeSen,
      postageFeeSen: shop.postageFeeSen,
      paymentMethods: shop.paymentMethods,
      paymentInstallments: normalizePaymentInstallments(shop.paymentInstallments),
      createdAt: shop.createdAt.toISOString(),
      updatedAt: shop.updatedAt.toISOString(),
    }
  }

  toPublicResource(shop: Shop): PublicShopResource {
    const { ownerUserId: _ownerUserId, createdAt: _createdAt, updatedAt: _updatedAt, ...rest } = this.toResource(shop)
    return rest
  }

  /** Effective orderability: manually open, not past the close date, shop not suspended, and pre-order open when in pre-order mode. */
  canAcceptOrders(shop: Shop, now = new Date()): boolean {
    if (!shop.isActive || !shop.isOrderOpen) return false
    if (shop.orderCloseAt && shop.orderCloseAt.getTime() <= now.getTime()) return false
    if (shop.saleType === 'preorder') return preorderOpen(shop, now)
    return true
  }

  async getMine(owner: { id: number; name: string }): Promise<Shop> {
    const existing = await this.shopRepository.findByOwnerUserId(owner.id)
    if (existing) return existing

    const baseSlug = slugify(owner.name)
    let slug = isReservedShopSlug(baseSlug) ? `${baseSlug}-kedai` : baseSlug
    for (let attempt = 0; attempt < 5 && (isReservedShopSlug(slug) || (await this.shopRepository.slugExists(slug))); attempt++) {
      slug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`
    }

    const shop = await this.shopRepository.create({
      ownerUserId: owner.id,
      name: owner.name,
      slug,
      paymentMethods: [...DEFAULT_PAYMENT_METHODS],
      paymentInstallments: [...DEFAULT_PAYMENT_INSTALLMENTS],
    })

    if (this.subscriptionRepository) {
      const startsAt = new Date()
      const endsAt = new Date(startsAt.getTime() + TRIAL_DAYS * 24 * 60 * 60 * 1000)
      await this.subscriptionRepository.upsertForShop({ shopId: shop.id, planId: null, status: 'trial', startsAt, endsAt })
    }

    return shop
  }

  async getMineResource(owner: { id: number; name: string }): Promise<ShopResource> {
    return this.toResource(await this.getMine(owner))
  }

  async updateMine(owner: { id: number; name: string }, data: UpdateShopData): Promise<ShopResource> {
    const shop = await this.getMine(owner)
    if (data.slug && isReservedShopSlug(data.slug)) {
      throw new ValidationException({ slug: ['This shop link is reserved. Please choose another link.'] })
    }
    if (data.slug && data.slug !== shop.slug && (await this.shopRepository.slugExists(data.slug, shop.id))) {
      throw new ValidationException({ slug: ['This shop link is already taken.'] })
    }
    if (data.paymentInstallments !== undefined && !isValidPaymentInstallments(data.paymentInstallments)) {
      throw new ValidationException({ paymentInstallments: ['Jumlah peratus bayaran mesti tepat 100%.'] })
    }

    const saleType = data.saleType ?? shop.saleType
    const nextData: UpdateShopData = { ...data, saleType }
    if (saleType === 'readystock') {
      nextData.preorderEnabled = false
      nextData.preorderClose = null
      nextData.preorderReady = null
    } else {
      const preorderEnabled = data.preorderEnabled ?? (data.saleType === 'preorder' ? true : shop.preorderEnabled)
      const preorderClose = data.preorderClose !== undefined ? data.preorderClose : shop.preorderClose
      const preorderReady = data.preorderReady !== undefined ? data.preorderReady : shop.preorderReady
      if (preorderClose && preorderReady && preorderClose > preorderReady) {
        throw new ValidationException({ preorderClose: ['Tarikh tutup mesti pada atau sebelum tarikh siap.'] })
      }
      nextData.preorderEnabled = preorderEnabled
      nextData.preorderClose = preorderClose
      nextData.preorderReady = preorderReady
    }

    try {
      const updated = await this.shopRepository.update(shop.id, nextData)
      if (!updated) throw new NotFoundException('Shop')
      return this.toResource(updated)
    } catch (error) {
      if (error instanceof DuplicateShopSlugError) {
        throw new ValidationException({ slug: ['This shop link is already taken.'] })
      }
      throw error
    }
  }

  async setActive(shopId: number, isActive: boolean): Promise<ShopResource> {
    const updated = await this.shopRepository.update(shopId, { isActive })
    if (!updated) throw new NotFoundException('Shop')
    return this.toResource(updated)
  }
}

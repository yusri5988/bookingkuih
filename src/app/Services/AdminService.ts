import type { OrderRepositoryContract } from '@/app/Repositories/OrderRepository'
import type { ProductLicenseRepositoryContract } from '@/app/Repositories/ProductLicenseRepository'
import type { ShopRepositoryContract } from '@/app/Repositories/ShopRepository'
import type { SubscriptionRepositoryContract } from '@/app/Repositories/SubscriptionRepository'
import type { MerchantSubscriptionResource } from '@/app/Models/Subscription'
import { ShopService } from '@/app/Services/ShopService'
import { SubscriptionService } from '@/app/Services/SubscriptionService'

export type AdminDashboardResource = {
  shopCount: number
  activeShopCount: number
  orderCount: number
  totalSalesSen: number
}

export type AdminMerchantResource = {
  shopId: number
  shopName: string
  slug: string
  isActive: boolean
  isOrderOpen: boolean
  ownerName: string
  ownerEmail: string
  subscription: MerchantSubscriptionResource | null
}

/** Admin Global (super-admin) platform overview and merchant management. */
export class AdminService {
  constructor(
    private shopRepository: ShopRepositoryContract,
    private orderRepository: OrderRepositoryContract,
    private subscriptionRepository: SubscriptionRepositoryContract,
    private productLicenseRepository?: ProductLicenseRepositoryContract,
  ) {}

  async dashboard(): Promise<AdminDashboardResource> {
    return this.orderRepository.globalStats()
  }

  async listMerchants(
    page: number,
    perPage: number,
  ): Promise<{ data: AdminMerchantResource[]; meta: { total: number; page: number; perPage: number } }> {
    const result = await this.shopRepository.paginateWithOwner(page, perPage)
    const subscriptionService = new SubscriptionService(this.subscriptionRepository, this.productLicenseRepository)
    const data: AdminMerchantResource[] = []
    for (const row of result.rows) {
      data.push({
        shopId: row.shop.id,
        shopName: row.shop.name,
        slug: row.shop.slug,
        isActive: row.shop.isActive,
        isOrderOpen: row.shop.isOrderOpen,
        ownerName: row.ownerName,
        ownerEmail: row.ownerEmail,
        subscription: await subscriptionService.getForShop(row.shop.id, row.shop.ownerUserId),
      })
    }
    return { data, meta: { total: result.total, page, perPage } }
  }

  async setShopActive(shopId: number, isActive: boolean) {
    return new ShopService(this.shopRepository).setActive(shopId, isActive)
  }
}

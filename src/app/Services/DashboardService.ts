import type { OrderRepositoryContract } from '@/app/Repositories/OrderRepository'

export type MerchantDashboardResource = {
  totalSalesSen: number
  orderCount: number
  amountPaidSen: number
  outstandingSen: number
  topProducts: { productName: string; orderedJars: number }[]
}

export class DashboardService {
  constructor(private orderRepository: OrderRepositoryContract) {}

  async merchantDashboard(shopId: number): Promise<MerchantDashboardResource> {
    const totals = await this.orderRepository.totalsByShop(shopId)
    const topProducts = await this.orderRepository.topProductsByShop(shopId, 5)
    return { ...totals, outstandingSen: totals.totalSalesSen - totals.amountPaidSen, topProducts }
  }
}

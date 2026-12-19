import type { ProductRepositoryContract } from '@/app/Repositories/ProductRepository'
import type { ShopRepositoryContract } from '@/app/Repositories/ShopRepository'
import { NotFoundException } from '@/app/Exceptions/NotFoundException'
import type { ProductResource } from '@/app/Models/Product'
import type { PublicShopResource } from '@/app/Models/Shop'
import { toProductResource } from '@/app/Services/ProductService'
import { ShopService } from '@/app/Services/ShopService'
import { productVisibleInStorefront } from '@/helpers/sales'

export type StorefrontProduct = {
  productId: number
  product: ProductResource
  priceSen: number
}

export type StorefrontResource = {
  shop: PublicShopResource
  canOrder: boolean
  products: StorefrontProduct[]
}

export class StorefrontService {
  constructor(
    private shopRepository: ShopRepositoryContract,
    private productRepository: ProductRepositoryContract,
  ) {}

  async getBySlug(slug: string): Promise<StorefrontResource> {
    const shop = await this.shopRepository.findBySlug(slug)
    if (!shop || !shop.isActive) throw new NotFoundException('Shop')
    const shopService = new ShopService(this.shopRepository)
    const products = await this.productRepository.listByShop(shop.id)
    return {
      shop: shopService.toPublicResource(shop),
      canOrder: shopService.canAcceptOrders(shop),
      products: products.filter((product) => productVisibleInStorefront(product)).map((product) => {
        return {
          productId: product.id,
          product: toProductResource(product),
          priceSen: product.priceSen,
        }
      }),
    }
  }
}

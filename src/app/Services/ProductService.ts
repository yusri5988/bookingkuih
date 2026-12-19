import type { CreateProductData, ProductRepositoryContract, UpdateProductData } from '@/app/Repositories/ProductRepository'
import { NotFoundException } from '@/app/Exceptions/NotFoundException'
import { ValidationException } from '@/app/Exceptions/ValidationException'
import type { Product, ProductResource } from '@/app/Models/Product'

export function toProductResource(product: Product): ProductResource {
  return {
    id: product.id,
    shopId: product.shopId,
    name: product.name,
    description: product.description,
    imageUrl: product.imageUrl,
    priceSen: product.priceSen,
    piecesPerJar: product.piecesPerJar,
    pickupEnabled: product.pickupEnabled,
    deliveryEnabled: product.deliveryEnabled,
    postageEnabled: product.postageEnabled,
    deliveryAreas: product.deliveryAreas,
    isAvailable: product.isAvailable,
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
  }
}

export class ProductService {
  constructor(private productRepository: ProductRepositoryContract) {}

  toResource(product: Product): ProductResource {
    return toProductResource(product)
  }

  async list(shopId: number): Promise<ProductResource[]> {
    const rows = await this.productRepository.listByShop(shopId)
    return rows.map((row) => this.toResource(row))
  }

  async create(shopId: number, data: Omit<CreateProductData, 'shopId'>): Promise<ProductResource> {
    const pickupEnabled = data.pickupEnabled ?? true
    const deliveryEnabled = data.deliveryEnabled ?? true
    const postageEnabled = data.postageEnabled ?? true
    this.assertFulfillment(pickupEnabled, deliveryEnabled, postageEnabled)
    const deliveryAreas = this.normalizeDeliveryAreas(deliveryEnabled, data.deliveryAreas)
    const product = await this.productRepository.create({
      ...data,
      pickupEnabled,
      deliveryEnabled,
      postageEnabled,
      deliveryAreas,
      shopId,
    })
    return this.toResource(product)
  }

  async update(shopId: number, id: number, data: UpdateProductData): Promise<ProductResource> {
    const existing = await this.findForShop(shopId, id)
    const pickupEnabled = data.pickupEnabled ?? existing.pickupEnabled
    const deliveryEnabled = data.deliveryEnabled ?? existing.deliveryEnabled
    const postageEnabled = data.postageEnabled ?? existing.postageEnabled
    this.assertFulfillment(pickupEnabled, deliveryEnabled, postageEnabled)
    const nextData: UpdateProductData = { ...data }
    if (!deliveryEnabled) {
      nextData.deliveryAreas = null
    } else if (data.deliveryAreas !== undefined) {
      nextData.deliveryAreas = this.normalizeDeliveryAreas(true, data.deliveryAreas)
    }
    const updated = await this.productRepository.update(id, nextData)
    if (!updated) throw new NotFoundException('Product')
    return this.toResource(updated)
  }

  async remove(shopId: number, id: number): Promise<void> {
    await this.findForShop(shopId, id)
    const deleted = await this.productRepository.delete(id)
    if (!deleted) throw new NotFoundException('Product')
  }

  async findForShop(shopId: number, id: number): Promise<Product> {
    const product = await this.productRepository.findById(id)
    if (!product || product.shopId !== shopId) throw new NotFoundException('Product')
    return product
  }

  private assertFulfillment(pickupEnabled: boolean, deliveryEnabled: boolean, postageEnabled: boolean): void {
    if (!pickupEnabled && !deliveryEnabled && !postageEnabled) {
      throw new ValidationException({
        pickupEnabled: ['Sila aktifkan sekurang-kurangnya satu cara penerimaan (Pick Up, Delivery atau Postage).'],
      })
    }
  }

  private normalizeDeliveryAreas(deliveryEnabled: boolean, deliveryAreas: string | null | undefined): string | null {
    if (!deliveryEnabled || !deliveryAreas) return null
    const trimmed = deliveryAreas.trim()
    return trimmed || null
  }
}

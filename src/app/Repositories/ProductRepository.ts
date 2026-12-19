import { asc, eq } from 'drizzle-orm'
import type { Database } from '@/database/client'
import { products } from '@/database/schema'
import type { Product } from '@/app/Models/Product'

export type CreateProductData = {
  shopId: number
  name: string
  description?: string | null
  imageUrl?: string | null
  priceSen: number
  piecesPerJar: number
  pickupEnabled?: boolean
  deliveryEnabled?: boolean
  postageEnabled?: boolean
  deliveryAreas?: string | null
  isAvailable?: boolean
}

export type UpdateProductData = Partial<Omit<CreateProductData, 'shopId'>>

export interface ProductRepositoryContract {
  findById(id: number): Promise<Product | undefined>
  listByShop(shopId: number): Promise<Product[]>
  create(data: CreateProductData): Promise<Product>
  update(id: number, data: UpdateProductData): Promise<Product | undefined>
  delete(id: number): Promise<boolean>
}

export class ProductRepository implements ProductRepositoryContract {
  constructor(private db: Database) {}

  async findById(id: number): Promise<Product | undefined> {
    const [row] = await this.db.select().from(products).where(eq(products.id, id)).limit(1)
    return row
  }

  async listByShop(shopId: number): Promise<Product[]> {
    return this.db.select().from(products).where(eq(products.shopId, shopId)).orderBy(asc(products.id))
  }

  async create(data: CreateProductData): Promise<Product> {
    const [row] = await this.db.insert(products).values(data).returning()
    if (!row) throw new Error('Product insert returned no row.')
    return row
  }

  async update(id: number, data: UpdateProductData): Promise<Product | undefined> {
    const [row] = await this.db
      .update(products)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(products.id, id))
      .returning()
    return row
  }

  async delete(id: number): Promise<boolean> {
    const result = await this.db.delete(products).where(eq(products.id, id)).returning({ id: products.id })
    return result.length > 0
  }
}

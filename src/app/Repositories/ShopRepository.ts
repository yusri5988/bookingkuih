import { and, asc, count, eq, ne } from 'drizzle-orm'
import type { Database } from '@/database/client'
import { shops, users } from '@/database/schema'
import type { Shop } from '@/app/Models/Shop'
import { DuplicateShopSlugError } from '@/app/Exceptions/DuplicateShopSlugError'
import type { SaleType } from '@/helpers/sales'

export type CreateShopData = {
  ownerUserId: number
  name: string
  slug: string
  logoUrl?: string | null
  whatsappPhone?: string | null
  address?: string | null
  bankInfo?: string | null
  duitnowQrUrl?: string | null
  isActive?: boolean
  isOrderOpen?: boolean
  orderCloseAt?: Date | null
  saleType?: SaleType
  preorderEnabled?: boolean
  preorderClose?: string | null
  preorderReady?: string | null
  deliveryFeeSen?: number
  postageFeeSen?: number
  paymentMethods: string[]
  paymentInstallments?: number[]
}

export type UpdateShopData = Partial<Omit<CreateShopData, 'ownerUserId'>>

export type ShopWithOwner = { shop: Shop; ownerName: string; ownerEmail: string }

export interface ShopRepositoryContract {
  findById(id: number): Promise<Shop | undefined>
  findByOwnerUserId(ownerUserId: number): Promise<Shop | undefined>
  findBySlug(slug: string): Promise<Shop | undefined>
  slugExists(slug: string, exceptShopId?: number): Promise<boolean>
  create(data: CreateShopData): Promise<Shop>
  update(id: number, data: UpdateShopData): Promise<Shop | undefined>
  paginateWithOwner(page: number, perPage: number): Promise<{ rows: ShopWithOwner[]; total: number }>
}

export class ShopRepository implements ShopRepositoryContract {
  constructor(private db: Database) {}

  async findById(id: number): Promise<Shop | undefined> {
    const [row] = await this.db.select().from(shops).where(eq(shops.id, id)).limit(1)
    return row
  }

  async findByOwnerUserId(ownerUserId: number): Promise<Shop | undefined> {
    const [row] = await this.db.select().from(shops).where(eq(shops.ownerUserId, ownerUserId)).limit(1)
    return row
  }

  async findBySlug(slug: string): Promise<Shop | undefined> {
    const [row] = await this.db.select().from(shops).where(eq(shops.slug, slug)).limit(1)
    return row
  }

  async slugExists(slug: string, exceptShopId?: number): Promise<boolean> {
    const conditions = exceptShopId === undefined
      ? eq(shops.slug, slug)
      : and(ne(shops.id, exceptShopId), eq(shops.slug, slug))
    const rows = await this.db.select({ id: shops.id }).from(shops).where(conditions).limit(1)
    return rows.length > 0
  }

  async create(data: CreateShopData): Promise<Shop> {
    try {
      const [row] = await this.db.insert(shops).values(data).returning()
      if (!row) throw new Error('Shop insert returned no row.')
      return row
    } catch (error) {
      if (this.isDuplicateSlug(error)) throw new DuplicateShopSlugError()
      throw error
    }
  }

  async update(id: number, data: UpdateShopData): Promise<Shop | undefined> {
    try {
      const [row] = await this.db
        .update(shops)
        .set({ ...data, updatedAt: new Date() })
        .where(eq(shops.id, id))
        .returning()
      return row
    } catch (error) {
      if (this.isDuplicateSlug(error)) throw new DuplicateShopSlugError()
      throw error
    }
  }

  async paginateWithOwner(page: number, perPage: number): Promise<{ rows: ShopWithOwner[]; total: number }> {
    const offset = (page - 1) * perPage
    const joins = await this.db
      .select({ shop: shops, ownerName: users.name, ownerEmail: users.email })
      .from(shops)
      .innerJoin(users, eq(shops.ownerUserId, users.id))
      .orderBy(asc(shops.id))
      .limit(perPage)
      .offset(offset)
    const [totals] = await this.db.select({ total: count() }).from(shops)
    return { rows: joins, total: totals?.total ?? 0 }
  }

  private isDuplicateSlug(error: unknown): boolean {
    if (!(error instanceof Error)) return false
    const code = (error as Error & { code?: string }).code
    return code === '23505'
      || /duplicate key value violates unique constraint.*shops_slug/i.test(error.message)
      || /shops_slug_unique/i.test(error.message)
  }
}

import { asc, eq } from 'drizzle-orm'
import type { Database } from '@/database/client'
import { merchantSubscriptions, subscriptionPlans } from '@/database/schema'
import type { MerchantSubscription, SubscriptionPlan } from '@/app/Models/Subscription'

export type CreatePlanData = {
  name: string
  description?: string | null
  priceSen: number
  durationDays: number
  isActive?: boolean
}

export type UpsertSubscriptionData = {
  shopId: number
  planId?: number | null
  status: MerchantSubscription['status']
  startsAt: Date
  endsAt: Date | null
}

export interface SubscriptionRepositoryContract {
  listPlans(): Promise<SubscriptionPlan[]>
  findPlanById(id: number): Promise<SubscriptionPlan | undefined>
  createPlan(data: CreatePlanData): Promise<SubscriptionPlan>
  updatePlan(id: number, data: Partial<CreatePlanData>): Promise<SubscriptionPlan | undefined>
  deletePlan(id: number): Promise<boolean>
  findByShopId(shopId: number): Promise<MerchantSubscription | undefined>
  upsertForShop(data: UpsertSubscriptionData): Promise<MerchantSubscription>
}

export class SubscriptionRepository implements SubscriptionRepositoryContract {
  constructor(private db: Database) {}

  async listPlans(): Promise<SubscriptionPlan[]> {
    return this.db.select().from(subscriptionPlans).orderBy(asc(subscriptionPlans.id))
  }

  async findPlanById(id: number): Promise<SubscriptionPlan | undefined> {
    const [row] = await this.db.select().from(subscriptionPlans).where(eq(subscriptionPlans.id, id)).limit(1)
    return row
  }

  async createPlan(data: CreatePlanData): Promise<SubscriptionPlan> {
    const [row] = await this.db.insert(subscriptionPlans).values(data).returning()
    if (!row) throw new Error('Subscription plan insert returned no row.')
    return row
  }

  async updatePlan(id: number, data: Partial<CreatePlanData>): Promise<SubscriptionPlan | undefined> {
    const [row] = await this.db
      .update(subscriptionPlans)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(subscriptionPlans.id, id))
      .returning()
    return row
  }

  async deletePlan(id: number): Promise<boolean> {
    const result = await this.db.delete(subscriptionPlans).where(eq(subscriptionPlans.id, id)).returning({ id: subscriptionPlans.id })
    return result.length > 0
  }

  async findByShopId(shopId: number): Promise<MerchantSubscription | undefined> {
    const [row] = await this.db
      .select()
      .from(merchantSubscriptions)
      .where(eq(merchantSubscriptions.shopId, shopId))
      .limit(1)
    return row
  }

  async upsertForShop(data: UpsertSubscriptionData): Promise<MerchantSubscription> {
    const [row] = await this.db
      .insert(merchantSubscriptions)
      .values(data)
      .onConflictDoUpdate({
        target: merchantSubscriptions.shopId,
        set: {
          planId: data.planId ?? null,
          status: data.status,
          startsAt: data.startsAt,
          endsAt: data.endsAt,
          updatedAt: new Date(),
        },
      })
      .returning()
    if (!row) throw new Error('Merchant subscription insert returned no row.')
    return row
  }
}

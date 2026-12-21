import type {
  CreatePlanData,
  SubscriptionRepositoryContract,
  UpsertSubscriptionData,
} from '@/app/Repositories/SubscriptionRepository'
import type { ProductLicenseRepositoryContract } from '@/app/Repositories/ProductLicenseRepository'
import { toLicenseOrderSummary } from '@/app/Models/ProductLicense'
import { NotFoundException } from '@/app/Exceptions/NotFoundException'
import type {
  MerchantSubscription,
  MerchantSubscriptionResource,
  SubscriptionPlan,
  SubscriptionPlanResource,
} from '@/app/Models/Subscription'

const DAY_MS = 24 * 60 * 60 * 1000

export class SubscriptionService {
  constructor(
    private subscriptionRepository: SubscriptionRepositoryContract,
    private productLicenseRepository?: ProductLicenseRepositoryContract,
  ) {}

  toPlanResource(plan: SubscriptionPlan): SubscriptionPlanResource {
    return {
      id: plan.id,
      name: plan.name,
      description: plan.description,
      priceSen: plan.priceSen,
      durationDays: plan.durationDays,
      isActive: plan.isActive,
      createdAt: plan.createdAt.toISOString(),
      updatedAt: plan.updatedAt.toISOString(),
    }
  }

  async toSubscriptionResource(
    subscription: MerchantSubscription,
    ownerUserId?: number,
  ): Promise<MerchantSubscriptionResource> {
    const plan = subscription.planId !== null
      ? await this.subscriptionRepository.findPlanById(subscription.planId)
      : undefined
    const license = ownerUserId !== undefined && this.productLicenseRepository
      ? await this.productLicenseRepository.findClaimedByUserId(ownerUserId)
      : undefined
    return {
      id: subscription.id,
      shopId: subscription.shopId,
      planId: subscription.planId,
      planName: plan?.name ?? null,
      status: subscription.status,
      startsAt: subscription.startsAt.toISOString(),
      endsAt: subscription.endsAt?.toISOString() ?? null,
      license: license ? toLicenseOrderSummary(license) : null,
      createdAt: subscription.createdAt.toISOString(),
      updatedAt: subscription.updatedAt.toISOString(),
    }
  }

  async listPlans(activeOnly = false): Promise<SubscriptionPlanResource[]> {
    const plans = await this.subscriptionRepository.listPlans()
    return plans
      .filter((plan) => !activeOnly || plan.isActive)
      .map((plan) => this.toPlanResource(plan))
  }

  async createPlan(data: CreatePlanData): Promise<SubscriptionPlanResource> {
    const plan = await this.subscriptionRepository.createPlan(data)
    return this.toPlanResource(plan)
  }

  async updatePlan(id: number, data: Partial<CreatePlanData>): Promise<SubscriptionPlanResource> {
    const updated = await this.subscriptionRepository.updatePlan(id, data)
    if (!updated) throw new NotFoundException('Subscription plan')
    return this.toPlanResource(updated)
  }

  async deletePlan(id: number): Promise<void> {
    const deleted = await this.subscriptionRepository.deletePlan(id)
    if (!deleted) throw new NotFoundException('Subscription plan')
  }

  async getForShop(shopId: number, ownerUserId?: number): Promise<MerchantSubscriptionResource | null> {
    const subscription = await this.subscriptionRepository.findByShopId(shopId)
    if (!subscription) return null
    return this.toSubscriptionResource(subscription, ownerUserId)
  }

  async assignPlanToShop(shopId: number, planId: number): Promise<MerchantSubscriptionResource> {
    const plan = await this.subscriptionRepository.findPlanById(planId)
    if (!plan) throw new NotFoundException('Subscription plan')
    const startsAt = new Date()
    const subscription = await this.subscriptionRepository.upsertForShop({
      shopId,
      planId: plan.id,
      status: 'active',
      startsAt,
      endsAt: new Date(startsAt.getTime() + plan.durationDays * DAY_MS),
    })
    return this.toSubscriptionResource(subscription)
  }

  async setStatusForShop(
    shopId: number,
    status: MerchantSubscription['status'],
  ): Promise<MerchantSubscriptionResource> {
    const existing = await this.subscriptionRepository.findByShopId(shopId)
    if (!existing) throw new NotFoundException('Merchant subscription')
    const subscription = await this.subscriptionRepository.upsertForShop({
      shopId,
      planId: existing.planId,
      status,
      startsAt: existing.startsAt,
      endsAt: existing.endsAt,
    } satisfies UpsertSubscriptionData)
    return this.toSubscriptionResource(subscription)
  }

  async extendShop(shopId: number, days: number): Promise<MerchantSubscriptionResource> {
    const existing = await this.subscriptionRepository.findByShopId(shopId)
    if (!existing) throw new NotFoundException('Merchant subscription')
    if (existing.endsAt === null) return this.toSubscriptionResource(existing)
    const base = existing.endsAt.getTime() > Date.now() ? existing.endsAt : new Date()
    const subscription = await this.subscriptionRepository.upsertForShop({
      shopId,
      planId: existing.planId,
      status: 'active',
      startsAt: existing.startsAt,
      endsAt: new Date(base.getTime() + days * DAY_MS),
    })
    return this.toSubscriptionResource(subscription)
  }
}

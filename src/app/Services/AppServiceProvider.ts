import { createFactory } from 'hono/factory'
import type { Database } from '@/database/client'
import type { AppEnv } from '@/app/Env'
import { UserRepository } from '@/app/Repositories/UserRepository'
import { AuthRepository } from '@/app/Repositories/AuthRepository'
import { RateLimitRepository } from '@/app/Repositories/RateLimitRepository'
import { ShopRepository } from '@/app/Repositories/ShopRepository'
import { ProductRepository } from '@/app/Repositories/ProductRepository'
import { OrderRepository } from '@/app/Repositories/OrderRepository'
import { SubscriptionRepository } from '@/app/Repositories/SubscriptionRepository'
import { UploadRepository } from '@/app/Repositories/UploadRepository'
import { ProductLicenseRepository } from '@/app/Repositories/ProductLicenseRepository'
import { AuthService } from '@/app/Services/AuthService'
import { EmailService } from '@/app/Services/EmailService'
import { UserService } from '@/app/Services/UserService'
import { ShopService } from '@/app/Services/ShopService'
import { ProductService } from '@/app/Services/ProductService'
import { OrderService } from '@/app/Services/OrderService'
import { StorefrontService } from '@/app/Services/StorefrontService'
import { DashboardService } from '@/app/Services/DashboardService'
import { SubscriptionService } from '@/app/Services/SubscriptionService'
import { AdminService } from '@/app/Services/AdminService'
import { UploadService } from '@/app/Services/UploadService'
import { ProductLicenseService } from '@/app/Services/ProductLicenseService'
import { MarketingWebhookService } from '@/app/Services/MarketingWebhookService'
import { ClaimCallbackService } from '@/app/Services/ClaimCallbackService'

/**
 * Hono factory typed with our env — used across the app layer so
 * handlers keep full type inference for `c.env` and `c.var`.
 */
export const factory = createFactory<AppEnv>()

/**
 * Helper to resolve UserService without repeated instantiation boilerplates.
 * The request-scoped database handle comes from the `database` middleware.
 */
export function userServiceFrom(db: Database) {
  return new UserService(new UserRepository(db))
}

export function authServiceFrom(db: Database, env: AppEnv['Bindings']) {
  return new AuthService(
    new UserService(new UserRepository(db)),
    new AuthRepository(db),
    env.JWT_SECRET,
    new EmailService(env.EMAIL)
  )
}

export function rateLimitRepoFromEnv(env: AppEnv['Bindings']) {
  return new RateLimitRepository(env)
}

export function shopServiceFrom(db: Database) {
  return new ShopService(new ShopRepository(db), new SubscriptionRepository(db))
}

export function productServiceFrom(db: Database) {
  return new ProductService(new ProductRepository(db))
}

export function orderServiceFrom(db: Database) {
  return new OrderService(
    new OrderRepository(db),
    new ShopRepository(db),
    new ProductRepository(db),
  )
}

export function storefrontServiceFrom(db: Database) {
  return new StorefrontService(
    new ShopRepository(db),
    new ProductRepository(db),
  )
}

export function dashboardServiceFrom(db: Database) {
  return new DashboardService(new OrderRepository(db))
}

export function subscriptionServiceFrom(db: Database) {
  return new SubscriptionService(new SubscriptionRepository(db), new ProductLicenseRepository(db))
}

export function adminServiceFrom(db: Database) {
  return new AdminService(
    new ShopRepository(db),
    new OrderRepository(db),
    new SubscriptionRepository(db),
    new ProductLicenseRepository(db),
  )
}

export function uploadServiceFrom(env: AppEnv['Bindings']) {
  if (!env.UPLOADS) throw new Error('UPLOADS R2 binding is not configured.')
  return new UploadService(new UploadRepository(env.UPLOADS))
}

export function productLicenseServiceFrom(db: Database, env: AppEnv['Bindings']) {
  return new ProductLicenseService(
    new ProductLicenseRepository(db),
    userServiceFrom(db),
    { productSlug: env.THEBRAINLOGIC_MARKETING_PRODUCT_SLUG },
  )
}

export function marketingWebhookServiceFrom(db: Database, env: AppEnv['Bindings']) {
  return new MarketingWebhookService(new ProductLicenseRepository(db), {
    signingSecret: env.THEBRAINLOGIC_MARKETING_PRODUCT_INTEGRATION_SECRET,
    expectedProductSlug: env.THEBRAINLOGIC_MARKETING_PRODUCT_SLUG,
  })
}

export function claimCallbackServiceFrom(db: Database, env: AppEnv['Bindings']) {
  return new ClaimCallbackService(new ProductLicenseRepository(db), {
    apiUrl: env.THEBRAINLOGIC_MARKETING_API_URL,
    productSlug: env.THEBRAINLOGIC_MARKETING_PRODUCT_SLUG,
    productApiKey: env.THEBRAINLOGIC_MARKETING_PRODUCT_API_KEY,
  })
}

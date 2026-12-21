import { and, asc, desc, eq, lte, ne } from 'drizzle-orm'
import type { Database } from '@/database/client'
import {
  claimCallbackOutbox,
  merchantSubscriptions,
  productLicenseDeliveries,
  productLicenses,
  shops,
  users,
} from '@/database/schema'
import type { ClaimCallbackOutbox, ProductLicense } from '@/app/Models/ProductLicense'
import type { User } from '@/app/Models/User'

export type PaidOrderDeliveryInput = {
  deliveryId: string
  eventType: string
  productSlug: string
  orderNumber: string
  licenseCode: string
  orderAmountMinor: number
  orderPaymentMethod: string
  receivedAt: Date
}

export type RegisterWithLicenseInput = {
  code: string
  productSlug: string
  name: string
  email: string
  passwordHash: string
  slugBase: string
  paymentMethods: string[]
  claimEventId: string
  claimedAt: Date
}

export type RegisterWithLicenseResult =
  | { kind: 'registered'; user: User; callback: ClaimCallbackOutbox }
  | { kind: 'invalid_code' }
  | { kind: 'already_claimed' }
  | { kind: 'email_taken' }

export type ClaimCallbackResult =
  | { outcome: 'sent'; statusCode: number | null; attemptedAt: Date }
  | { outcome: 'retry'; statusCode: number | null; error: string; attemptedAt: Date }
  | { outcome: 'failed'; statusCode: number | null; error: string; attemptedAt: Date }

export interface ProductLicenseRepositoryContract {
  recordPaidOrderDelivery(input: PaidOrderDeliveryInput): Promise<'stored' | 'duplicate'>
  findUnclaimedByCode(code: string, productSlug: string): Promise<ProductLicense | undefined>
  findClaimedByUserId(userId: number): Promise<ProductLicense | undefined>
  registerWithLicense(input: RegisterWithLicenseInput): Promise<RegisterWithLicenseResult>
  findDueCallbacks(now: Date, limit: number): Promise<ClaimCallbackOutbox[]>
  recordCallbackResult(claimEventId: string, result: ClaimCallbackResult): Promise<void>
}

export class ProductLicenseRepository implements ProductLicenseRepositoryContract {
  constructor(private db: Database) {}

  async recordPaidOrderDelivery(input: PaidOrderDeliveryInput): Promise<'stored' | 'duplicate'> {
    return this.db.transaction(async (tx) => {
      const [delivery] = await tx
        .insert(productLicenseDeliveries)
        .values({
          deliveryId: input.deliveryId,
          eventType: input.eventType,
          productSlug: input.productSlug,
          orderNumber: input.orderNumber,
          receivedAt: input.receivedAt,
        })
        .onConflictDoNothing({ target: productLicenseDeliveries.deliveryId })
        .returning({ deliveryId: productLicenseDeliveries.deliveryId })

      if (!delivery) return 'duplicate'

      // The same code can only exist once even if a different delivery ID
      // carries it. Delivery replay is already prevented by the inbox key.
      await tx
        .insert(productLicenses)
        .values({
          code: input.licenseCode,
          productSlug: input.productSlug,
          orderNumber: input.orderNumber,
          orderAmountMinor: input.orderAmountMinor,
          orderPaymentMethod: input.orderPaymentMethod,
          status: 'unclaimed',
          deliveryId: input.deliveryId,
        })
        .onConflictDoNothing({ target: productLicenses.code })

      return 'stored'
    })
  }

  async findUnclaimedByCode(code: string, productSlug: string): Promise<ProductLicense | undefined> {
    const [row] = await this.db
      .select()
      .from(productLicenses)
      .where(
        and(
          eq(productLicenses.code, code),
          eq(productLicenses.productSlug, productSlug),
          eq(productLicenses.status, 'unclaimed'),
        )
      )
      .limit(1)
    return row
  }

  async findClaimedByUserId(userId: number): Promise<ProductLicense | undefined> {
    const [row] = await this.db
      .select()
      .from(productLicenses)
      .where(
        and(
          eq(productLicenses.claimedByUserId, userId),
          eq(productLicenses.status, 'claimed'),
        )
      )
      .orderBy(desc(productLicenses.claimedAt), desc(productLicenses.id))
      .limit(1)
    return row
  }

  async registerWithLicense(input: RegisterWithLicenseInput): Promise<RegisterWithLicenseResult> {
    try {
      return await this.db.transaction(async (tx) => {
        const [license] = await tx
          .select()
          .from(productLicenses)
          .where(
            and(
              eq(productLicenses.code, input.code),
              eq(productLicenses.productSlug, input.productSlug),
            )
          )
          .for('update')
          .limit(1)

        if (!license) return { kind: 'invalid_code' }
        if (license.status !== 'unclaimed') return { kind: 'already_claimed' }

        const [existingUser] = await tx
          .select({ id: users.id })
          .from(users)
          .where(eq(users.email, input.email))
          .limit(1)
        if (existingUser) return { kind: 'email_taken' }

        const [user] = await tx
          .insert(users)
          .values({
            name: input.name,
            email: input.email,
            passwordHash: input.passwordHash,
            role: 'merchant',
          })
          .returning()
        if (!user) throw new Error('User insert returned no row.')

        let slug = input.slugBase
        for (let attempt = 0; attempt < 5; attempt++) {
          const [taken] = await tx
            .select({ id: shops.id })
            .from(shops)
            .where(eq(shops.slug, slug))
            .limit(1)
          if (!taken) break
          const suffix = attempt === 4
            ? crypto.randomUUID().slice(0, 8)
            : Math.random().toString(36).slice(2, 6)
          slug = `${input.slugBase}-${suffix}`
        }

        const [shop] = await tx
          .insert(shops)
          .values({
            ownerUserId: user.id,
            name: input.name,
            slug,
            paymentMethods: input.paymentMethods,
          })
          .returning()
        if (!shop) throw new Error('Shop insert returned no row.')

        await tx.insert(merchantSubscriptions).values({
          shopId: shop.id,
          planId: null,
          status: 'active',
          startsAt: input.claimedAt,
          endsAt: null,
        })

        const [claimed] = await tx
          .update(productLicenses)
          .set({
            status: 'claimed',
            claimEventId: input.claimEventId,
            claimedAt: input.claimedAt,
            claimedByUserId: user.id,
            updatedAt: input.claimedAt,
          })
          .where(and(eq(productLicenses.id, license.id), eq(productLicenses.status, 'unclaimed')))
          .returning()
        if (!claimed) throw new Error('License claim did not commit.')

        const [callback] = await tx
          .insert(claimCallbackOutbox)
          .values({
            claimEventId: input.claimEventId,
            licenseCode: claimed.code,
            claimedAt: input.claimedAt,
            status: 'pending',
            attempts: 0,
            nextAttemptAt: input.claimedAt,
          })
          .returning()
        if (!callback) throw new Error('Claim callback outbox insert returned no row.')

        return { kind: 'registered', user, callback }
      })
    } catch (error) {
      if (isDuplicateEmailError(error)) return { kind: 'email_taken' }
      throw error
    }
  }

  async findDueCallbacks(now: Date, limit: number): Promise<ClaimCallbackOutbox[]> {
    return this.db
      .select()
      .from(claimCallbackOutbox)
      .where(
        and(
          eq(claimCallbackOutbox.status, 'pending'),
          lte(claimCallbackOutbox.nextAttemptAt, now),
        )
      )
      .orderBy(asc(claimCallbackOutbox.nextAttemptAt))
      .limit(limit)
  }

  async recordCallbackResult(claimEventId: string, result: ClaimCallbackResult): Promise<void> {
    const [existing] = await this.db
      .select()
      .from(claimCallbackOutbox)
      .where(eq(claimCallbackOutbox.claimEventId, claimEventId))
      .limit(1)
    if (!existing || existing.status === 'sent') return

    const attempts = existing.attempts + 1
    if (result.outcome === 'sent') {
      await this.db
        .update(claimCallbackOutbox)
        .set({
          status: 'sent',
          attempts,
          lastStatusCode: result.statusCode,
          lastError: null,
          lastAttemptAt: result.attemptedAt,
          updatedAt: result.attemptedAt,
        })
        .where(eq(claimCallbackOutbox.claimEventId, claimEventId))
      return
    }

    if (result.outcome === 'failed') {
      await this.db
        .update(claimCallbackOutbox)
        .set({
          status: 'failed',
          attempts,
          lastStatusCode: result.statusCode,
          lastError: result.error.slice(0, 500),
          lastAttemptAt: result.attemptedAt,
          updatedAt: result.attemptedAt,
        })
        .where(
          and(
            eq(claimCallbackOutbox.claimEventId, claimEventId),
            ne(claimCallbackOutbox.status, 'sent'),
          )
        )
      return
    }

    const delayMs = Math.min(60 * 60 * 1000, 60_000 * 2 ** Math.min(attempts, 6))
    await this.db
      .update(claimCallbackOutbox)
      .set({
        status: 'pending',
        attempts,
        lastStatusCode: result.statusCode,
        lastError: result.error.slice(0, 500),
        lastAttemptAt: result.attemptedAt,
        nextAttemptAt: new Date(result.attemptedAt.getTime() + delayMs),
        updatedAt: result.attemptedAt,
      })
      .where(
        and(
          eq(claimCallbackOutbox.claimEventId, claimEventId),
          ne(claimCallbackOutbox.status, 'sent'),
        )
      )
  }
}

function isDuplicateEmailError(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  const code = (error as Error & { code?: string }).code
  return code === '23505'
    && (/users_email_key/i.test(error.message)
      || /users_email_unique/i.test(error.message)
      || /duplicate key value violates unique constraint.*users/i.test(error.message))
}

import { ValidationException } from '@/app/Exceptions/ValidationException'
import type { ClaimCallbackOutbox } from '@/app/Models/ProductLicense'
import type { UserResource } from '@/app/Models/User'
import type { ProductLicenseRepositoryContract } from '@/app/Repositories/ProductLicenseRepository'
import type { UserService } from '@/app/Services/UserService'
import { DEFAULT_PAYMENT_METHODS, isReservedShopSlug, slugify } from '@/app/Services/ShopService'
import { normalizeLicenseCode } from '@/app/Services/MarketingWebhookService'

export type LicenseRegistrationInput = {
  code: string
  name: string
  email: string
  password: string
}

export type LicenseRegistrationResult = {
  user: UserResource
  callback: ClaimCallbackOutbox
}

export class ProductLicenseService {
  constructor(
    private productLicenseRepository: ProductLicenseRepositoryContract,
    private userService: Pick<UserService, 'hashPassword' | 'toResource'>,
    private options: { productSlug: string },
  ) {}

  /**
   * Claims a TheBrainlogic license code and activates a merchant account in
   * one database transaction. The claim, account, shop, lifetime subscription
   * and callback outbox row either all commit or all roll back.
   */
  async register(input: LicenseRegistrationInput): Promise<LicenseRegistrationResult> {
    if (!this.options.productSlug) {
      throw new Error('THEBRAINLOGIC_MARKETING_PRODUCT_SLUG is not configured.')
    }

    const code = normalizeLicenseCode(input.code)
    const rawSlug = slugify(input.name)
    const slugBase = isReservedShopSlug(rawSlug) ? `${rawSlug}-kedai` : rawSlug
    const passwordHash = await this.userService.hashPassword(input.password)
    const claimedAt = new Date()
    const claimEventId = `claim-evt-${crypto.randomUUID()}`

    const result = await this.productLicenseRepository.registerWithLicense({
      code,
      productSlug: this.options.productSlug,
      name: input.name,
      email: input.email,
      passwordHash,
      slugBase,
      paymentMethods: [...DEFAULT_PAYMENT_METHODS],
      claimEventId,
      claimedAt,
    })

    if (result.kind === 'invalid_code') {
      throw new ValidationException({ code: ['Kod lesen tidak sah.'] })
    }
    if (result.kind === 'already_claimed') {
      throw new ValidationException({ code: ['Kod lesen ini telah digunakan.'] })
    }
    if (result.kind === 'email_taken') {
      throw new ValidationException({ email: ['E-mel ini sudah didaftarkan.'] })
    }

    return {
      user: this.userService.toResource(result.user),
      callback: result.callback,
    }
  }
}

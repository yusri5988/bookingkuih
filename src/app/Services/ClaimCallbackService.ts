import type { ClaimCallbackOutbox } from '@/app/Models/ProductLicense'
import type { ProductLicenseRepositoryContract } from '@/app/Repositories/ProductLicenseRepository'

export type ClaimCallbackConfig = {
  apiUrl: string
  productSlug: string
  productApiKey: string
}

export type FetchLike = typeof fetch

const DEFAULT_TIMEOUT_MS = 8_000

/**
 * Reports a committed local license claim to TheBrainlogic. Claim state is
 * already durable before this runs; a failed callback is retried later with
 * the same claimEventId and claimedAt.
 */
export class ClaimCallbackService {
  constructor(
    private productLicenseRepository: ProductLicenseRepositoryContract,
    private config: ClaimCallbackConfig,
    private fetcher: FetchLike = fetch,
    private timeoutMs = DEFAULT_TIMEOUT_MS,
  ) {}

  async attempt(item: ClaimCallbackOutbox): Promise<void> {
    const attemptedAt = new Date()
    if (!this.config.apiUrl || !this.config.productSlug || !this.config.productApiKey) {
      await this.productLicenseRepository.recordCallbackResult(item.claimEventId, {
        outcome: 'failed',
        statusCode: null,
        error: 'TheBrainlogic claim callback configuration is incomplete.',
        attemptedAt,
      })
      return
    }

    const url = `${this.config.apiUrl.replace(/\/+$/, '')}/api/products/claim-callback`
    try {
      // Call with the global receiver expected by the runtime's native fetch;
      // invoking it as `this.fetcher(...)` binds the service instance instead.
      const response = await this.fetcher.call(globalThis, url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.config.productApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          code: item.licenseCode,
          productSlug: this.config.productSlug,
          claimEventId: item.claimEventId,
          claimedAt: item.claimedAt.toISOString(),
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      })

      if (response.status === 200) {
        await this.productLicenseRepository.recordCallbackResult(item.claimEventId, {
          outcome: 'sent',
          statusCode: response.status,
          attemptedAt,
        })
        return
      }

      const error = `TheBrainlogic claim callback returned HTTP ${response.status}.`
      if (response.status >= 500 || response.status === 429) {
        await this.productLicenseRepository.recordCallbackResult(item.claimEventId, {
          outcome: 'retry',
          statusCode: response.status,
          error,
          attemptedAt,
        })
      } else {
        await this.productLicenseRepository.recordCallbackResult(item.claimEventId, {
          outcome: 'failed',
          statusCode: response.status,
          error,
          attemptedAt,
        })
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown network error.'
      await this.productLicenseRepository.recordCallbackResult(item.claimEventId, {
        outcome: 'retry',
        statusCode: null,
        error: message,
        attemptedAt,
      })
    }
  }
}

export async function processDueClaimCallbacks(
  repository: ProductLicenseRepositoryContract,
  config: ClaimCallbackConfig,
  options: { now?: Date; limit?: number; fetcher?: FetchLike } = {},
): Promise<number> {
  const service = new ClaimCallbackService(repository, config, options.fetcher)
  const due = await repository.findDueCallbacks(options.now ?? new Date(), options.limit ?? 10)
  for (const item of due) {
    try {
      await service.attempt(item)
    } catch (error) {
      console.error(JSON.stringify({
        message: 'Claim callback attempt failed',
        claimEventId: item.claimEventId,
        error: error instanceof Error ? error.message : 'unknown',
      }))
    }
  }
  return due.length
}

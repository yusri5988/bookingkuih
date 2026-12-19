import type { Bindings } from '@/app/Env'
import { ProductLicenseRepository } from '@/app/Repositories/ProductLicenseRepository'
import { processDueClaimCallbacks } from '@/app/Services/ClaimCallbackService'
import { connectDb } from '@/database/client'

/**
 * Cron entry point. Opens its own request/invocation-scoped PostgreSQL
 * connection through Hyperdrive and closes it before the invocation ends.
 */
export async function runDueClaimCallbacks(env: Bindings): Promise<void> {
  const { db, close } = connectDb(env.HYPERDRIVE.connectionString)
  try {
    const repository = new ProductLicenseRepository(db)
    await processDueClaimCallbacks(repository, {
      apiUrl: env.THEBRAINLOGIC_MARKETING_API_URL,
      productSlug: env.THEBRAINLOGIC_MARKETING_PRODUCT_SLUG,
      productApiKey: env.THEBRAINLOGIC_MARKETING_PRODUCT_API_KEY,
    })
  } finally {
    await close()
  }
}

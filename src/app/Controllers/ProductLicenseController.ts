import { registerWithLicenseRequest } from '@/app/Requests/ProductLicenseRequest'
import {
  claimCallbackServiceFrom,
  factory,
  productLicenseServiceFrom,
} from '@/app/Services/AppServiceProvider'
import { withData } from '@/helpers/response'

const register = factory.createHandlers(registerWithLicenseRequest, async (c) => {
  const result = await productLicenseServiceFrom(c.var.db!, c.env).register(c.req.valid('json'))

  // The claim is already committed. Try to update My Licenses immediately;
  // the cron outbox retries any transient failure with the same event ID.
  try {
    await claimCallbackServiceFrom(c.var.db!, c.env).attempt(result.callback)
  } catch (error) {
    console.error(JSON.stringify({
      message: 'Immediate claim callback attempt failed',
      claimEventId: result.callback.claimEventId,
      error: error instanceof Error ? error.message : 'unknown',
    }))
  }

  return withData(result.user, 201)
})

export const ProductLicenseController = { register }

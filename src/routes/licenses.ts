import { Hono } from 'hono'
import type { AppEnv } from '@/app/Env'
import { rateLimit } from '@/app/Middleware/RateLimit'
import { ProductLicenseController } from '@/app/Controllers/ProductLicenseController'

/**
 * TheBrainlogic license activation routes - mounted at `/api/licenses`.
 * The public registration flow on `/register` stays free; this route is the
 * license-code registration flow used by the TheBrainlogic registration URL.
 */
const licenseRoutes = new Hono<AppEnv>()

licenseRoutes.post(
  '/register',
  rateLimit({ scope: 'license:register', limit: 10, windowSeconds: 3600 }),
  ...ProductLicenseController.register,
)

export default licenseRoutes

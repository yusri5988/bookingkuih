import { Hono } from 'hono'
import type { AppEnv } from '@/app/Env'
import { auth, requireRole } from '@/app/Middleware/Auth'
import { rateLimit } from '@/app/Middleware/RateLimit'
import { UploadController } from '@/app/Controllers/UploadController'

/**
 * Upload routes — mounted at `/api/uploads`.
 * Merchant images require a merchant account; customer payment proofs are
 * public but rate-limited and image-only (enforced in UploadService).
 */
const uploadsRoutes = new Hono<AppEnv>()

uploadsRoutes.post('/merchant', auth, requireRole('merchant'), ...UploadController.uploadMerchantImage)
uploadsRoutes.post(
  '/payment-proof',
  rateLimit({ scope: 'upload:proof', limit: 20, windowSeconds: 3600 }),
  ...UploadController.uploadPaymentProof,
)
uploadsRoutes.get('/*', ...UploadController.getUpload)

export default uploadsRoutes

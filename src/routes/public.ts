import { Hono } from 'hono'
import type { AppEnv } from '@/app/Env'
import { rateLimit } from '@/app/Middleware/RateLimit'
import { PublicController } from '@/app/Controllers/PublicController'

/**
 * Public/customer routes — mounted at `/api/public`.
 * Customers need no account: orders are placed against a shop slug and
 * tracked with the order's tracking token.
 */
const publicRoutes = new Hono<AppEnv>()

publicRoutes.get('/shops/:slug', ...PublicController.storefront)
publicRoutes.post(
  '/shops/:slug/orders',
  rateLimit({ scope: 'public:order', limit: 20, windowSeconds: 60 }),
  ...PublicController.createOrder,
)
publicRoutes.get('/orders/track/:token', ...PublicController.trackOrder)
publicRoutes.post('/orders/track/:token/payment-proof', ...PublicController.submitPaymentProof)

export default publicRoutes

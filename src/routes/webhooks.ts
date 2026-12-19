import { Hono } from 'hono'
import type { AppEnv } from '@/app/Env'
import { MarketingWebhookController } from '@/app/Controllers/MarketingWebhookController'

/**
 * Inbound signed webhooks - mounted at `/api/webhooks`.
 * Authentication is the HMAC signature verified inside the controller's
 * service, before the raw body is parsed as JSON.
 */
const webhookRoutes = new Hono<AppEnv>()

webhookRoutes.post('/thebrainlogic/product', ...MarketingWebhookController.receiveProductEvent)

export default webhookRoutes

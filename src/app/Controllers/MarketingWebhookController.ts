import { factory, marketingWebhookServiceFrom } from '@/app/Services/AppServiceProvider'
import { withData } from '@/helpers/response'

const receiveProductEvent = factory.createHandlers(async (c) => {
  // Read the exact raw bytes first. Signature verification must happen before
  // any JSON parsing so a modified body can never be trusted.
  const rawBody = new Uint8Array(await c.req.arrayBuffer())
  const result = await marketingWebhookServiceFrom(c.var.db!, c.env).handle(rawBody, {
    timestamp: c.req.header('X-TheBrainlogic-Timestamp'),
    signature: c.req.header('X-TheBrainlogic-Signature'),
    delivery: c.req.header('X-TheBrainlogic-Delivery'),
    event: c.req.header('X-TheBrainlogic-Event'),
  })
  return withData(result)
})

export const MarketingWebhookController = { receiveProductEvent }

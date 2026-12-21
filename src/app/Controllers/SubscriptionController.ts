import { factory, subscriptionServiceFrom } from '@/app/Services/AppServiceProvider'
import { merchantShopFor } from '@/app/Controllers/merchantShop'
import { withData } from '@/helpers/response'

const mine = factory.createHandlers(async (c) => {
  const shop = await merchantShopFor(c)
  return withData(await subscriptionServiceFrom(c.var.db!).getForShop(shop.id, shop.ownerUserId))
})

const plans = factory.createHandlers(async (c) => {
  return withData(await subscriptionServiceFrom(c.var.db!).listPlans(true))
})

export const SubscriptionController = { mine, plans }

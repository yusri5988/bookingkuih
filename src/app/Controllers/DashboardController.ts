import { factory, dashboardServiceFrom } from '@/app/Services/AppServiceProvider'
import { merchantShopFor } from '@/app/Controllers/merchantShop'
import { withData } from '@/helpers/response'

const merchant = factory.createHandlers(async (c) => {
  const shop = await merchantShopFor(c)
  return withData(await dashboardServiceFrom(c.var.db!).merchantDashboard(shop.id))
})

export const DashboardController = { merchant }

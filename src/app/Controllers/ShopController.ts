import { factory, shopServiceFrom } from '@/app/Services/AppServiceProvider'
import { updateShopRequest } from '@/app/Requests/ShopRequest'
import { withData } from '@/helpers/response'

const showMine = factory.createHandlers(async (c) => {
  const user = c.get('user')!
  const shop = await shopServiceFrom(c.var.db!).getMineResource(user)
  return withData(shop)
})

const updateMine = factory.createHandlers(updateShopRequest, async (c) => {
  const user = c.get('user')!
  const shop = await shopServiceFrom(c.var.db!).updateMine(user, c.req.valid('json'))
  return withData(shop)
})

export const ShopController = { showMine, updateMine }

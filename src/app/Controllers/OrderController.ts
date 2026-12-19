import { factory, orderServiceFrom } from '@/app/Services/AppServiceProvider'
import {
  listOrdersRequest,
  orderIdParamRequest,
  orderSummaryRequest,
  updateOrderRequest,
} from '@/app/Requests/OrderRequest'
import { merchantShopFor } from '@/app/Controllers/merchantShop'
import { paginated, withData } from '@/helpers/response'

const index = factory.createHandlers(listOrdersRequest, async (c) => {
  const shop = await merchantShopFor(c)
  const query = c.req.valid('query')
  const result = await orderServiceFrom(c.var.db!).listForShop(shop.id, query)
  return paginated(result.data, result.meta)
})

const summary = factory.createHandlers(orderSummaryRequest, async (c) => {
  const shop = await merchantShopFor(c)
  const query = c.req.valid('query')
  return withData(await orderServiceFrom(c.var.db!).summaryForShop(shop.id, query))
})

const show = factory.createHandlers(orderIdParamRequest, async (c) => {
  const shop = await merchantShopFor(c)
  const { id } = c.req.valid('param')
  return withData(await orderServiceFrom(c.var.db!).getForShop(shop.id, id))
})

const update = factory.createHandlers(orderIdParamRequest, updateOrderRequest, async (c) => {
  const shop = await merchantShopFor(c)
  const { id } = c.req.valid('param')
  const order = await orderServiceFrom(c.var.db!).updateForShop(shop.id, id, c.req.valid('json'))
  return withData(order)
})

export const OrderController = { index, summary, show, update }

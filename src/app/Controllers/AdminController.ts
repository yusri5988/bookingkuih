import { factory, adminServiceFrom, subscriptionServiceFrom } from '@/app/Services/AppServiceProvider'
import {
  assignPlanRequest,
  createPlanRequest,
  extendSubscriptionRequest,
  listMerchantsQueryRequest,
  planIdParamRequest,
  setSubscriptionStatusRequest,
  updatePlanRequest,
} from '@/app/Requests/SubscriptionRequest'
import { setShopActiveRequest, shopIdParamRequest } from '@/app/Requests/ShopRequest'
import { paginated, withData } from '@/helpers/response'

const dashboard = factory.createHandlers(async (c) => {
  return withData(await adminServiceFrom(c.var.db!).dashboard())
})

const merchants = factory.createHandlers(listMerchantsQueryRequest, async (c) => {
  const { page, perPage } = c.req.valid('query')
  const result = await adminServiceFrom(c.var.db!).listMerchants(page, perPage)
  return paginated(result.data, result.meta)
})

const setShopActive = factory.createHandlers(shopIdParamRequest, setShopActiveRequest, async (c) => {
  const { id } = c.req.valid('param')
  const shop = await adminServiceFrom(c.var.db!).setShopActive(id, c.req.valid('json').isActive)
  return withData(shop)
})

const listPlans = factory.createHandlers(async (c) => {
  return withData(await subscriptionServiceFrom(c.var.db!).listPlans(false))
})

const createPlan = factory.createHandlers(createPlanRequest, async (c) => {
  const body = c.req.valid('json')
  const plan = await subscriptionServiceFrom(c.var.db!).createPlan({
    ...body,
    description: body.description ?? null,
  })
  return withData(plan, 201)
})

const updatePlan = factory.createHandlers(planIdParamRequest, updatePlanRequest, async (c) => {
  const { id } = c.req.valid('param')
  const plan = await subscriptionServiceFrom(c.var.db!).updatePlan(id, c.req.valid('json'))
  return withData(plan)
})

const deletePlan = factory.createHandlers(planIdParamRequest, async (c) => {
  const { id } = c.req.valid('param')
  await subscriptionServiceFrom(c.var.db!).deletePlan(id)
  return c.body(null, 204)
})

const assignPlan = factory.createHandlers(shopIdParamRequest, assignPlanRequest, async (c) => {
  const { id } = c.req.valid('param')
  const subscription = await subscriptionServiceFrom(c.var.db!).assignPlanToShop(id, c.req.valid('json').planId)
  return withData(subscription)
})

const extendSubscription = factory.createHandlers(shopIdParamRequest, extendSubscriptionRequest, async (c) => {
  const { id } = c.req.valid('param')
  const subscription = await subscriptionServiceFrom(c.var.db!).extendShop(id, c.req.valid('json').days)
  return withData(subscription)
})

const setSubscriptionStatus = factory.createHandlers(shopIdParamRequest, setSubscriptionStatusRequest, async (c) => {
  const { id } = c.req.valid('param')
  const subscription = await subscriptionServiceFrom(c.var.db!).setStatusForShop(id, c.req.valid('json').status)
  return withData(subscription)
})

export const AdminController = {
  dashboard,
  merchants,
  setShopActive,
  listPlans,
  createPlan,
  updatePlan,
  deletePlan,
  assignPlan,
  extendSubscription,
  setSubscriptionStatus,
}

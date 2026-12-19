import { factory, orderServiceFrom, storefrontServiceFrom } from '@/app/Services/AppServiceProvider'
import { slugParamRequest } from '@/app/Requests/ShopRequest'
import {
  createOrderRequest,
  submitPaymentProofRequest,
  trackingTokenParamRequest,
} from '@/app/Requests/OrderRequest'
import { withData } from '@/helpers/response'

const storefront = factory.createHandlers(slugParamRequest, async (c) => {
  const { slug } = c.req.valid('param')
  return withData(await storefrontServiceFrom(c.var.db!).getBySlug(slug))
})

const createOrder = factory.createHandlers(slugParamRequest, createOrderRequest, async (c) => {
  const { slug } = c.req.valid('param')
  const body = c.req.valid('json')
  const created = await orderServiceFrom(c.var.db!).createPublicOrder(slug, {
    ...body,
    customerEmail: body.customerEmail ?? null,
    deliveryAddress: body.deliveryAddress ?? null,
    pickupDate: body.pickupDate ?? null,
    pickupSlot: body.pickupSlot ?? null,
    notes: body.notes ?? null,
  })
  return withData(created, 201)
})

const trackOrder = factory.createHandlers(trackingTokenParamRequest, async (c) => {
  const { token } = c.req.valid('param')
  return withData(await orderServiceFrom(c.var.db!).getByTrackingToken(token))
})

const submitPaymentProof = factory.createHandlers(trackingTokenParamRequest, submitPaymentProofRequest, async (c) => {
  const { token } = c.req.valid('param')
  const order = await orderServiceFrom(c.var.db!).submitPaymentProof(token, c.req.valid('json').paymentProofUrl)
  return withData(order)
})

export const PublicController = { storefront, createOrder, trackOrder, submitPaymentProof }

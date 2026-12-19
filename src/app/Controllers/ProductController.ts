import type { Context } from 'hono'
import type { AppEnv } from '@/app/Env'
import { factory, productServiceFrom } from '@/app/Services/AppServiceProvider'
import { createProductRequest, productIdParamRequest, updateProductRequest } from '@/app/Requests/ProductRequest'
import { merchantShopFor } from '@/app/Controllers/merchantShop'
import { withData } from '@/helpers/response'

async function shopIdFor(c: Context<AppEnv>) {
  return (await merchantShopFor(c)).id
}

const index = factory.createHandlers(async (c) => {
  const shopId = await shopIdFor(c)
  return withData(await productServiceFrom(c.var.db!).list(shopId))
})

const store = factory.createHandlers(createProductRequest, async (c) => {
  const shopId = await shopIdFor(c)
  const body = c.req.valid('json')
  const product = await productServiceFrom(c.var.db!).create(shopId, {
    ...body,
    description: body.description ?? null,
    imageUrl: body.imageUrl ?? null,
    deliveryAreas: body.deliveryAreas ?? null,
  })
  return withData(product, 201)
})

const update = factory.createHandlers(productIdParamRequest, updateProductRequest, async (c) => {
  const shopId = await shopIdFor(c)
  const { id } = c.req.valid('param')
  const product = await productServiceFrom(c.var.db!).update(shopId, id, c.req.valid('json'))
  return withData(product)
})

const destroy = factory.createHandlers(productIdParamRequest, async (c) => {
  const shopId = await shopIdFor(c)
  const { id } = c.req.valid('param')
  await productServiceFrom(c.var.db!).remove(shopId, id)
  return c.body(null, 204)
})

export const ProductController = { index, store, update, destroy }

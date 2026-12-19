import type { Context } from 'hono'
import type { AppEnv } from '@/app/Env'
import { factory, uploadServiceFrom } from '@/app/Services/AppServiceProvider'
import { ValidationException } from '@/app/Exceptions/ValidationException'
import { withData } from '@/helpers/response'

async function readImageFile(c: Context<AppEnv>): Promise<File> {
  const body = await c.req.parseBody().catch(() => null)
  const file = body && typeof body === 'object' && 'file' in body ? (body as { file: unknown }).file : undefined
  if (!(file instanceof File)) {
    throw new ValidationException({ file: ['Please choose an image file to upload.'] })
  }
  return file
}

const uploadMerchantImage = factory.createHandlers(async (c) => {
  const user = c.get('user')!
  const file = await readImageFile(c)
  const result = await uploadServiceFrom(c.env).uploadImage(file, 'merchant', String(user.id))
  return withData(result, 201)
})

const uploadPaymentProof = factory.createHandlers(async (c) => {
  const file = await readImageFile(c)
  const result = await uploadServiceFrom(c.env).uploadImage(file, 'proofs', 'public')
  return withData(result, 201)
})

const getUpload = factory.createHandlers(async (c) => {
  const prefix = '/api/uploads/'
  const path = new URL(c.req.url).pathname
  const key = decodeURIComponent(path.startsWith(prefix) ? path.slice(prefix.length) : '')
  if (!key || key.includes('..')) {
    return c.json({ message: 'Not Found' }, 404)
  }
  const object = await uploadServiceFrom(c.env).getImage(key)
  if (!object) return c.json({ message: 'Not Found' }, 404)
  return new Response(object.body, {
    headers: {
      'Content-Type': object.contentType,
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  })
})

export const UploadController = { uploadMerchantImage, uploadPaymentProof, getUpload }

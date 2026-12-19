import { z } from 'zod'
import { HTTPException } from 'hono/http-exception'
import { ValidationException } from '@/app/Exceptions/ValidationException'
import type { ProductLicenseRepositoryContract } from '@/app/Repositories/ProductLicenseRepository'

const MAX_CLOCK_SKEW_SECONDS = 300
const HEX_SHA256_SIGNATURE = /^sha256=([a-f0-9]{64})$/i
const UNIX_TIMESTAMP = /^\d+$/

export type SignatureVerificationResult =
  | { ok: true }
  | { ok: false; reason: 'missing' | 'stale' | 'invalid' }

export type MarketingWebhookHeaders = {
  timestamp?: string
  signature?: string
  delivery?: string
  event?: string
}

export type MarketingWebhookResult = {
  received: true
  duplicate?: boolean
  ignored?: boolean
}

const baseEventSchema = z.object({
  id: z.string().trim().min(1).max(200),
  type: z.string().trim().min(1).max(100),
})

const paidOrderEventSchema = z.object({
  id: z.string().trim().min(1).max(200),
  type: z.literal('product.order.paid'),
  data: z.object({
    product: z.object({
      slug: z.string().trim().min(1).max(150),
    }),
    order: z.object({
      orderNumber: z.string().trim().min(1).max(150),
      amountMinor: z.number().int().nonnegative(),
      paymentMethod: z.string().trim().min(1).max(100),
    }),
    license: z.object({
      code: z.string().trim().min(1).max(128),
    }),
  }),
})

function timingSafeEqualBytes(left: Uint8Array, right: Uint8Array): boolean {
  if (left.byteLength !== right.byteLength) return false
  let difference = 0
  for (let index = 0; index < left.byteLength; index++) {
    difference |= left[index]! ^ right[index]!
  }
  return difference === 0
}

function hexToBytes(hex: string): Uint8Array | null {
  if (hex.length % 2 !== 0) return null
  const bytes = new Uint8Array(hex.length / 2)
  for (let index = 0; index < bytes.length; index++) {
    const value = Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16)
    if (Number.isNaN(value)) return null
    bytes[index] = value
  }
  return bytes
}

/**
 * Verifies `X-TheBrainlogic-Signature` (`sha256=<hex HMAC-SHA256>` over
 * `<timestamp>.<raw-body>`) and rejects timestamps outside the allowed window.
 * The caller must run this before parsing JSON.
 */
export async function verifyTheBrainlogicWebhookSignature(input: {
  rawBody: Uint8Array
  timestamp: string | undefined
  signature: string | undefined
  secret: string
  nowMs?: number
  toleranceSeconds?: number
}): Promise<SignatureVerificationResult> {
  const timestampHeader = input.timestamp?.trim()
  const signatureHeader = input.signature?.trim()
  if (!timestampHeader || !signatureHeader) return { ok: false, reason: 'missing' }

  if (!UNIX_TIMESTAMP.test(timestampHeader)) return { ok: false, reason: 'invalid' }
  const timestamp = Number(timestampHeader)
  if (!Number.isSafeInteger(timestamp)) return { ok: false, reason: 'invalid' }

  const nowSeconds = Math.floor((input.nowMs ?? Date.now()) / 1000)
  const tolerance = input.toleranceSeconds ?? MAX_CLOCK_SKEW_SECONDS
  if (Math.abs(nowSeconds - timestamp) > tolerance) return { ok: false, reason: 'stale' }

  const signatureMatch = HEX_SHA256_SIGNATURE.exec(signatureHeader)
  if (!signatureMatch?.[1]) return { ok: false, reason: 'invalid' }
  const supplied = hexToBytes(signatureMatch[1])
  if (!supplied || supplied.byteLength !== 32) return { ok: false, reason: 'invalid' }
  if (!input.secret) return { ok: false, reason: 'invalid' }

  const encoder = new TextEncoder()
  const prefix = encoder.encode(`${timestampHeader}.`)
  const signedMessage = new Uint8Array(prefix.byteLength + input.rawBody.byteLength)
  signedMessage.set(prefix)
  signedMessage.set(input.rawBody, prefix.byteLength)

  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(input.secret) as BufferSource,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const expected = new Uint8Array(
    await crypto.subtle.sign('HMAC', key, signedMessage as BufferSource),
  )

  return timingSafeEqualBytes(expected, supplied) ? { ok: true } : { ok: false, reason: 'invalid' }
}

function validationErrors(error: { issues: z.ZodIssue[] }): Record<string, string[]> {
  const errors: Record<string, string[]> = {}
  for (const issue of error.issues) {
    const field = issue.path.length > 0 ? issue.path.join('.') : '_request'
    errors[field] ??= []
    errors[field].push(issue.message)
  }
  return errors
}

export class MarketingWebhookService {
  constructor(
    private productLicenseRepository: ProductLicenseRepositoryContract,
    private options: {
      signingSecret: string
      expectedProductSlug: string
      now?: () => Date
    },
  ) {}

  async handle(
    rawBody: Uint8Array,
    headers: MarketingWebhookHeaders,
  ): Promise<MarketingWebhookResult> {
    if (!this.options.signingSecret) {
      throw new Error('THEBRAINLOGIC_MARKETING_PRODUCT_INTEGRATION_SECRET is not configured.')
    }
    if (!this.options.expectedProductSlug) {
      throw new Error('THEBRAINLOGIC_MARKETING_PRODUCT_SLUG is not configured.')
    }

    const now = this.options.now?.() ?? new Date()
    const verification = await verifyTheBrainlogicWebhookSignature({
      rawBody,
      timestamp: headers.timestamp,
      signature: headers.signature,
      secret: this.options.signingSecret,
      nowMs: now.getTime(),
    })
    if (!verification.ok) {
      throw new HTTPException(401, { message: 'Invalid webhook signature or timestamp.' })
    }

    let parsedJson: unknown
    try {
      parsedJson = JSON.parse(new TextDecoder().decode(rawBody))
    } catch {
      throw new HTTPException(400, { message: 'Malformed JSON body.' })
    }

    const base = baseEventSchema.safeParse(parsedJson)
    if (!base.success) {
      throw new ValidationException(validationErrors(base.error))
    }

    if (headers.event?.trim() && headers.event.trim() !== base.data.type) {
      throw new HTTPException(400, { message: 'Webhook event header does not match payload.' })
    }
    if (headers.delivery?.trim() && headers.delivery.trim() !== base.data.id) {
      throw new HTTPException(400, { message: 'Webhook delivery header does not match payload.' })
    }

    // Unknown event types (for example the legacy redemption event) are
    // acknowledged without touching license state.
    if (base.data.type !== 'product.order.paid') {
      return { received: true, ignored: true }
    }

    const event = paidOrderEventSchema.safeParse(parsedJson)
    if (!event.success) {
      throw new ValidationException(validationErrors(event.error))
    }
    if (event.data.data.product.slug !== this.options.expectedProductSlug) {
      throw new ValidationException({
        'data.product.slug': ['The webhook does not belong to this product.'],
      })
    }

    const deliveryId = headers.delivery?.trim() || event.data.id
    const outcome = await this.productLicenseRepository.recordPaidOrderDelivery({
      deliveryId,
      eventType: event.data.type,
      productSlug: event.data.data.product.slug,
      orderNumber: event.data.data.order.orderNumber,
      licenseCode: normalizeLicenseCode(event.data.data.license.code),
      orderAmountMinor: event.data.data.order.amountMinor,
      orderPaymentMethod: event.data.data.order.paymentMethod,
      receivedAt: now,
    })

    return outcome === 'duplicate'
      ? { received: true, duplicate: true }
      : { received: true }
  }
}

export function normalizeLicenseCode(code: string): string {
  return code.trim().toUpperCase()
}

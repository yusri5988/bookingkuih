import { boolean, date, index, integer, jsonb, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core'

/**
 * Drizzle schema — the single source of truth for the PostgreSQL database.
 * Edit here, then run `npm run db:generate` to create migrations.
 *
 * Mirrors Laravel's database/migrations file naming: YYYY_MM_DD_HHMMSS_name.
 */
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  // 'admin' = Admin Global (platform), 'merchant' = Admin Peniaga, 'user' = legacy.
  role: text('role', { enum: ['admin', 'merchant', 'user'] }).notNull().default('merchant'),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
})

export const passwordResetTokens = pgTable(
  'password_reset_tokens',
  {
    email: text('email')
      .primaryKey()
      .references(() => users.email, { onDelete: 'cascade', onUpdate: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [index('password_reset_tokens_expires_at_idx').on(table.expiresAt)]
)

export const authSessions = pgTable(
  'auth_sessions',
  {
    id: text('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    index('auth_sessions_user_id_idx').on(table.userId),
    index('auth_sessions_expires_at_idx').on(table.expiresAt),
  ]
)

/** One peniaga (merchant user) owns exactly one shop (tenant). */
export const shops = pgTable(
  'shops',
  {
    id: serial('id').primaryKey(),
    ownerUserId: integer('owner_user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    logoUrl: text('logo_url'),
    whatsappPhone: text('whatsapp_phone'),
    address: text('address'),
    bankInfo: text('bank_info'),
    duitnowQrUrl: text('duitnow_qr_url'),
    /** Suspended by Admin Global — storefront hidden, orders blocked. */
    isActive: boolean('is_active').notNull().default(true),
    /** Manual open/close switch controlled by the merchant. */
    isOrderOpen: boolean('is_order_open').notNull().default(true),
    orderCloseAt: timestamp('order_close_at', { withTimezone: true, mode: 'date' }),
    /** Global sale mode for all products in this shop. */
    saleType: text('sale_type', { enum: ['preorder', 'readystock'] }).notNull().default('preorder'),
    /** Global pre-order on/off switch (used when saleType is 'preorder'). */
    preorderEnabled: boolean('preorder_enabled').notNull().default(true),
    preorderClose: date('preorder_close', { mode: 'string' }),
    preorderReady: date('preorder_ready', { mode: 'string' }),
    deliveryFeeSen: integer('delivery_fee_sen').notNull().default(0),
    postageFeeSen: integer('postage_fee_sen').notNull().default(0),
    paymentMethods: jsonb('payment_methods').$type<string[]>().notNull(),
    /** Installment percentages for pre-order payments (e.g. [100], [50, 50], [30, 30, 40]). Sums to 100. */
    paymentInstallments: jsonb('payment_installments').$type<number[]>().notNull().default([100]),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [index('shops_owner_user_id_idx').on(table.ownerUserId)],
)

export const products = pgTable(
  'products',
  {
    id: serial('id').primaryKey(),
    shopId: integer('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    imageUrl: text('image_url'),
    priceSen: integer('price_sen').notNull(),
    piecesPerJar: integer('pieces_per_jar').notNull(),
    pickupEnabled: boolean('pickup_enabled').notNull().default(true),
    deliveryEnabled: boolean('delivery_enabled').notNull().default(true),
    postageEnabled: boolean('postage_enabled').notNull().default(true),
    deliveryAreas: text('delivery_areas'),
    isAvailable: boolean('is_available').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [index('products_shop_id_idx').on(table.shopId)],
)

export const orders = pgTable(
  'orders',
  {
    id: serial('id').primaryKey(),
    shopId: integer('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    orderNumber: text('order_number').notNull().unique(),
    /** SHA-256 hash of the customer tracking token (plain token shown once). */
    trackingTokenHash: text('tracking_token_hash').notNull().unique(),
    customerName: text('customer_name').notNull(),
    customerPhone: text('customer_phone').notNull(),
    customerEmail: text('customer_email'),
    fulfillmentMethod: text('fulfillment_method', { enum: ['pickup', 'cod', 'courier'] }).notNull(),
    deliveryAddress: text('delivery_address'),
    deliveryFeeSen: integer('delivery_fee_sen').notNull().default(0),
    subtotalSen: integer('subtotal_sen').notNull(),
    totalSen: integer('total_sen').notNull(),
    amountPaidSen: integer('amount_paid_sen').notNull().default(0),
    paymentMethod: text('payment_method', {
      enum: ['manual_transfer', 'duitnow_qr', 'pay_at_pickup'],
    }).notNull(),
    paymentStatus: text('payment_status', {
      enum: ['unpaid', 'deposit_paid', 'pending_review', 'fully_paid', 'refunded'],
    })
      .notNull()
      .default('unpaid'),
    orderStatus: text('order_status', {
      enum: ['received', 'confirmed', 'preparing', 'ready_for_pickup', 'out_for_delivery', 'completed', 'cancelled'],
    })
      .notNull()
      .default('received'),
    source: text('source', { enum: ['online', 'manual'] }).notNull().default('online'),
    paymentProofUrl: text('payment_proof_url'),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    index('orders_shop_created_idx').on(table.shopId, table.createdAt),
    index('orders_shop_phone_idx').on(table.shopId, table.customerPhone),
  ],
)

/**
 * Payment attempts/receipts for an order. Pre-order customers may pay a
 * deposit first and the balance later; each receipt is kept as its own row.
 */
export const orderPayments = pgTable(
  'order_payments',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['deposit', 'balance', 'full'] }).notNull(),
    amountSen: integer('amount_sen').notNull(),
    proofUrl: text('proof_url').notNull(),
    status: text('status', { enum: ['pending_review', 'approved', 'rejected'] })
      .notNull()
      .default('pending_review'),
    rejectionReason: text('rejection_reason'),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    index('order_payments_order_id_idx').on(table.orderId),
    index('order_payments_order_status_idx').on(table.orderId, table.status),
  ],
)

export const orderItems = pgTable(
  'order_items',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    productId: integer('product_id').references(() => products.id, { onDelete: 'set null' }),
    /** Snapshot at order time so history survives later product edits/deletes. */
    saleType: text('sale_type', { enum: ['preorder', 'readystock'] }).notNull().default('preorder'),
    productName: text('product_name').notNull(),
    piecesPerJar: integer('pieces_per_jar').notNull(),
    unitPriceSen: integer('unit_price_sen').notNull(),
    quantity: integer('quantity').notNull(),
    lineTotalSen: integer('line_total_sen').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    index('order_items_order_id_idx').on(table.orderId),
    index('order_items_product_id_idx').on(table.productId),
  ],
)

export const subscriptionPlans = pgTable('subscription_plans', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description'),
  priceSen: integer('price_sen').notNull(),
  durationDays: integer('duration_days').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
})

/** Current SaaS subscription per shop (one row per shop, updated in place). */
export const merchantSubscriptions = pgTable(
  'merchant_subscriptions',
  {
    id: serial('id').primaryKey(),
    shopId: integer('shop_id')
      .notNull()
      .unique()
      .references(() => shops.id, { onDelete: 'cascade' }),
    planId: integer('plan_id').references(() => subscriptionPlans.id, { onDelete: 'set null' }),
    status: text('status', { enum: ['trial', 'active', 'expired', 'suspended', 'cancelled'] })
      .notNull()
      .default('trial'),
    startsAt: timestamp('starts_at', { withTimezone: true, mode: 'date' }).notNull(),
    /** Null means no expiry (for example, an active TheBrainlogic license). */
    endsAt: timestamp('ends_at', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [index('merchant_subscriptions_shop_id_idx').on(table.shopId)],
)

/**
 * Inbox for signed TheBrainlogic `product.order.paid` webhook deliveries.
 * The delivery ID is the idempotency key for at-least-once delivery.
 */
export const productLicenseDeliveries = pgTable('product_license_deliveries', {
  deliveryId: text('delivery_id').primaryKey(),
  eventType: text('event_type').notNull(),
  productSlug: text('product_slug'),
  orderNumber: text('order_number'),
  receivedAt: timestamp('received_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
})

/**
 * License codes received from TheBrainlogic. This table is the authoritative
 * source of truth for whether a code has been claimed by a BookingKuih account.
 */
export const productLicenses = pgTable(
  'product_licenses',
  {
    id: serial('id').primaryKey(),
    code: text('code').notNull().unique(),
    productSlug: text('product_slug').notNull(),
    orderNumber: text('order_number'),
    orderAmountMinor: integer('order_amount_minor').notNull().default(0),
    orderPaymentMethod: text('order_payment_method').notNull().default('unknown'),
    status: text('status', { enum: ['unclaimed', 'claimed'] }).notNull().default('unclaimed'),
    claimEventId: text('claim_event_id').unique(),
    claimedAt: timestamp('claimed_at', { withTimezone: true, mode: 'date' }),
    claimedByUserId: integer('claimed_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    deliveryId: text('delivery_id').references(() => productLicenseDeliveries.deliveryId, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    index('product_licenses_status_idx').on(table.status),
    index('product_licenses_claimed_by_user_id_idx').on(table.claimedByUserId),
  ],
)

/**
 * Outbox for reporting claimed licenses back to TheBrainlogic. Retries reuse
 * the same claimEventId and claimedAt so the callback is idempotent.
 */
export const claimCallbackOutbox = pgTable(
  'claim_callback_outbox',
  {
    claimEventId: text('claim_event_id').primaryKey(),
    licenseCode: text('license_code')
      .notNull()
      .references(() => productLicenses.code, { onDelete: 'cascade' }),
    claimedAt: timestamp('claimed_at', { withTimezone: true, mode: 'date' }).notNull(),
    status: text('status', { enum: ['pending', 'sent', 'failed'] }).notNull().default('pending'),
    attempts: integer('attempts').notNull().default(0),
    nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    lastStatusCode: integer('last_status_code'),
    lastError: text('last_error'),
    lastAttemptAt: timestamp('last_attempt_at', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    index('claim_callback_outbox_status_next_attempt_idx').on(table.status, table.nextAttemptAt),
  ],
)

export type UserRow = typeof users.$inferSelect
export type AuthSessionRow = typeof authSessions.$inferSelect
export type NewAuthSessionRow = typeof authSessions.$inferInsert
export type ShopRow = typeof shops.$inferSelect
export type ProductRow = typeof products.$inferSelect
export type OrderRow = typeof orders.$inferSelect
export type OrderPaymentRow = typeof orderPayments.$inferSelect
export type NewOrderPaymentRow = typeof orderPayments.$inferInsert
export type OrderItemRow = typeof orderItems.$inferSelect
export type SubscriptionPlanRow = typeof subscriptionPlans.$inferSelect
export type MerchantSubscriptionRow = typeof merchantSubscriptions.$inferSelect
export type ProductLicenseDeliveryRow = typeof productLicenseDeliveries.$inferSelect
export type ProductLicenseRow = typeof productLicenses.$inferSelect
export type ClaimCallbackOutboxRow = typeof claimCallbackOutbox.$inferSelect

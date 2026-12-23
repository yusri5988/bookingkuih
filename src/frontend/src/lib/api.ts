import { FULFILLMENT_LABELS, type FulfillmentMethod } from '../../../helpers/fulfillment'
import {
  DEFAULT_PAYMENT_INSTALLMENTS,
  MAX_PAYMENT_INSTALLMENTS,
  buildInstallmentSchedule,
  buildPaymentOptions,
  effectiveInstallmentPercentages,
  isValidPaymentInstallments,
  normalizePaymentInstallments,
  splitInstallmentsEvenly,
  type PaymentInstallmentOption,
  type PaymentInstallmentStep,
} from '../../../helpers/payments'
import { SALE_TYPE_LABELS, type SaleType } from '../../../helpers/sales'
export {
  FULFILLMENT_LABELS,
  type FulfillmentMethod,
  SALE_TYPE_LABELS,
  type SaleType,
  DEFAULT_PAYMENT_INSTALLMENTS,
  MAX_PAYMENT_INSTALLMENTS,
  buildInstallmentSchedule,
  buildPaymentOptions,
  effectiveInstallmentPercentages,
  isValidPaymentInstallments,
  normalizePaymentInstallments,
  splitInstallmentsEvenly,
  type PaymentInstallmentOption,
  type PaymentInstallmentStep,
}

const TOKEN_KEY = 'bookingkuih_token'

export type UserResource = {
  id: number
  name: string
  email: string
  role: 'admin' | 'merchant' | 'user'
  createdAt: string
}

// ---------------------------------------------------------------------------
// Domain types (safe API shapes, money as integer sen)
// ---------------------------------------------------------------------------

export type ShopResource = {
  id: number
  ownerUserId: number
  name: string
  slug: string
  logoUrl: string | null
  whatsappPhone: string | null
  address: string | null
  bankInfo: string | null
  duitnowQrUrl: string | null
  isActive: boolean
  isOrderOpen: boolean
  orderCloseAt: string | null
  saleType: SaleType
  preorderEnabled: boolean
  preorderClose: string | null
  preorderReady: string | null
  deliveryFeeSen: number
  postageFeeSen: number
  paymentMethods: string[]
  paymentInstallments: number[]
  createdAt: string
  updatedAt: string
}

export type PublicShopResource = Omit<ShopResource, 'ownerUserId' | 'createdAt' | 'updatedAt'>

export type UpdateShopBody = Partial<
  Pick<
    ShopResource,
    | 'name'
    | 'slug'
    | 'logoUrl'
    | 'whatsappPhone'
    | 'address'
    | 'bankInfo'
    | 'duitnowQrUrl'
    | 'isOrderOpen'
    | 'orderCloseAt'
    | 'saleType'
    | 'preorderEnabled'
    | 'preorderClose'
    | 'preorderReady'
    | 'deliveryFeeSen'
    | 'postageFeeSen'
    | 'paymentMethods'
    | 'paymentInstallments'
  >
>

export type ProductResource = {
  id: number
  shopId: number
  name: string
  description: string | null
  imageUrl: string | null
  priceSen: number
  piecesPerJar: number
  pickupEnabled: boolean
  deliveryEnabled: boolean
  postageEnabled: boolean
  deliveryAreas: string | null
  isAvailable: boolean
  createdAt: string
  updatedAt: string
}

export type PaymentStatus = 'unpaid' | 'deposit_paid' | 'pending_review' | 'fully_paid' | 'refunded'
export type OrderStatus =
  | 'received'
  | 'confirmed'
  | 'preparing'
  | 'ready_for_pickup'
  | 'out_for_delivery'
  | 'completed'
  | 'cancelled'
export type PaymentMethod = 'manual_transfer' | 'duitnow_qr' | 'pay_at_pickup'

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  unpaid: 'Belum bayar',
  deposit_paid: 'Deposit dibayar',
  pending_review: 'Menunggu semakan',
  fully_paid: 'Bayaran penuh',
  refunded: 'Refund',
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  received: 'Order diterima',
  confirmed: 'Order disahkan',
  preparing: 'Dalam penyediaan',
  ready_for_pickup: 'Sedia untuk pickup',
  out_for_delivery: 'Dalam penghantaran',
  completed: 'Selesai',
  cancelled: 'Dibatalkan',
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  manual_transfer: 'Pindahan bank manual',
  duitnow_qr: 'DuitNow QR',
  pay_at_pickup: 'Bayar semasa pickup',
}

export type OrderItemResource = {
  id: number
  productId: number | null
  saleType: SaleType
  productName: string
  piecesPerJar: number
  unitPriceSen: number
  quantity: number
  lineTotalSen: number
}

export type OrderPaymentKind = 'deposit' | 'balance' | 'full'
export type OrderPaymentStatus = 'pending_review' | 'approved' | 'rejected'

export const ORDER_PAYMENT_KIND_LABELS: Record<OrderPaymentKind, string> = {
  deposit: 'Deposit',
  balance: 'Baki bayaran',
  full: 'Bayaran penuh',
}

export const ORDER_PAYMENT_STATUS_LABELS: Record<OrderPaymentStatus, string> = {
  pending_review: 'Menunggu semakan',
  approved: 'Diluluskan',
  rejected: 'Ditolak',
}

export type OrderPaymentResource = {
  id: number
  kind: OrderPaymentKind
  amountSen: number
  proofUrl: string
  status: OrderPaymentStatus
  rejectionReason: string | null
  reviewedAt: string | null
  createdAt: string
}

export type OrderResource = {
  id: number
  shopId: number
  orderNumber: string
  customerName: string
  customerPhone: string
  customerEmail: string | null
  fulfillmentMethod: FulfillmentMethod
  deliveryAddress: string | null
  deliveryFeeSen: number
  subtotalSen: number
  totalSen: number
  amountPaidSen: number
  paymentMethod: PaymentMethod
  paymentStatus: PaymentStatus
  orderStatus: OrderStatus
  source: 'online' | 'manual'
  paymentProofUrl: string | null
  notes: string | null
  items: OrderItemResource[]
  payments: OrderPaymentResource[]
  createdAt: string
  updatedAt: string
}

export type PublicOrderPaymentDetails = {
  shopName: string
  whatsappPhone: string | null
  bankInfo: string | null
  duitnowQrUrl: string | null
  paymentInstallments: number[]
}

export type PublicOrderResource = Omit<
  OrderResource,
  'shopId' | 'notes' | 'source' | 'customerEmail'
> & {
  paymentDetails: PublicOrderPaymentDetails | null
}

export type CreateOrderBody = {
  customerName: string
  customerPhone: string
  customerEmail?: string | null
  fulfillmentMethod: FulfillmentMethod
  deliveryAddress?: string | null
  paymentMethod: PaymentMethod
  notes?: string | null
  items: { productId: number; quantity: number }[]
}

export type CreatedOrder = { order: OrderResource; trackingToken: string }

export type StorefrontProduct = {
  productId: number
  product: ProductResource
  priceSen: number
}

export type StorefrontResource = {
  shop: PublicShopResource
  canOrder: boolean
  products: StorefrontProduct[]
}

export type MerchantDashboardResource = {
  totalSalesSen: number
  orderCount: number
  amountPaidSen: number
  outstandingSen: number
  topProducts: { productName: string; orderedJars: number }[]
}

export type OrderSummaryByProduct = {
  productName: string
  totalJars: number
  orderCount: number
  totalSalesSen: number
}

export type OrderSummaryByCustomer = {
  customerKey: string
  customerName: string
  customerPhone: string
  orderCount: number
  totalJars: number
  totalSalesSen: number
  amountPaidSen: number
  balanceSen: number
  items: { productName: string; quantity: number }[]
}

export type OrderSummaryResource = {
  totals: {
    orderCount: number
    customerCount: number
    totalJars: number
    totalSalesSen: number
    amountPaidSen: number
    balanceSen: number
  }
  byProduct: OrderSummaryByProduct[]
  byCustomer: OrderSummaryByCustomer[]
}

export type SubscriptionPlanResource = {
  id: number
  name: string
  description: string | null
  priceSen: number
  durationDays: number
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export type LicenseOrderKind = 'paid' | 'free'

export type LicenseOrderSummary = {
  kind: LicenseOrderKind
  orderNumber: string | null
  orderAmountMinor: number
  orderPaymentMethod: string
  claimedAt: string | null
}

export type MerchantSubscriptionResource = {
  id: number
  shopId: number
  planId: number | null
  planName: string | null
  status: 'trial' | 'active' | 'expired' | 'suspended' | 'cancelled'
  startsAt: string
  endsAt: string | null
  license?: LicenseOrderSummary | null
  createdAt: string
  updatedAt: string
}

export type AdminDashboardResource = {
  shopCount: number
  activeShopCount: number
  orderCount: number
  totalSalesSen: number
}

export type AdminMerchantResource = {
  shopId: number
  shopName: string
  slug: string
  isActive: boolean
  isOrderOpen: boolean
  ownerName: string
  ownerEmail: string
  subscription: MerchantSubscriptionResource | null
}

export type UploadResult = { key: string; url: string }

export type Paginated<T> = { data: T[]; meta: { total: number; page: number; perPage: number } }

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function formatRM(sen: number): string {
  return `RM${(sen / 100).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

/** Form input value (RM) for a sen amount. */
export function rmInputValue(sen: number | null | undefined): string {
  if (sen === null || sen === undefined) return ''
  return (sen / 100).toFixed(2)
}

/** Parse an RM form string into integer sen; null when empty/invalid. */
export function senFromRMInput(value: string): number | null {
  const trimmed = value.trim()
  if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(trimmed)) return null
  const parsed = Number(trimmed)
  if (!Number.isFinite(parsed) || parsed < 0) return null
  return Math.round(parsed * 100)
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('en-MY', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function formatDate(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** Convert a local phone number to international format digits for wa.me links. */
export function whatsappDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  if (digits.startsWith('60')) return digits
  if (digits.startsWith('0')) return `60${digits.slice(1)}`
  return digits
}

export function homeForRole(role: UserResource['role']): string {
  if (role === 'admin') return '/admin'
  if (role === 'merchant') return '/merchant'
  return '/profile'
}

// ---------------------------------------------------------------------------
// HTTP plumbing
// ---------------------------------------------------------------------------

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token)
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY)
}

export class ApiErrorException extends Error {
  constructor(
    message: string,
    public errors?: Record<string, string[]>,
    public status?: number,
  ) {
    super(message)
  }
}

type ApiEnvelope<T> = { data: T }
type ApiError = { message: string; errors?: Record<string, string[]> }
type PaginatedEnvelope<T> = { data: T[]; meta: { total: number; page: number; perPage: number } }

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  if (init.body) headers.set('Content-Type', 'application/json')

  const token = getToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const res = await fetch(path, { ...init, headers })
  if (res.status === 204) return undefined as T
  const body = (await res.json().catch(() => null)) as ApiEnvelope<T> & ApiError | null

  if (!res.ok) {
    throw new ApiErrorException(
      body?.message ?? 'Request failed.',
      body?.errors,
      res.status,
    )
  }

  return body!.data
}

async function requestPaginated<T>(path: string): Promise<Paginated<T>> {
  const headers = new Headers()
  const token = getToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const res = await fetch(path, { headers })
  const body = (await res.json().catch(() => null)) as PaginatedEnvelope<T> & ApiError | null
  if (!res.ok) {
    throw new ApiErrorException(body?.message ?? 'Request failed.', body?.errors, res.status)
  }
  return { data: body!.data, meta: body!.meta }
}

async function uploadFile(path: string, file: File, authenticated: boolean): Promise<UploadResult> {
  const form = new FormData()
  form.append('file', file)
  const headers = new Headers()
  if (authenticated) {
    const token = getToken()
    if (token) headers.set('Authorization', `Bearer ${token}`)
  }
  const res = await fetch(path, { method: 'POST', headers, body: form })
  const body = (await res.json().catch(() => null)) as ApiEnvelope<UploadResult> & ApiError | null
  if (!res.ok) {
    throw new ApiErrorException(body?.message ?? 'Upload failed.', body?.errors, res.status)
  }
  return body!.data
}

function json(body: unknown): RequestInit {
  return { body: JSON.stringify(body) }
}

function ordersQuery(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value))
  }
  const query = search.toString()
  return query ? `?${query}` : ''
}

// ---------------------------------------------------------------------------
// API service layer
// ---------------------------------------------------------------------------

export const api = {
  // Auth / account
  login(email: string, password: string) {
    return request<{ token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
  },

  requestPasswordReset(email: string) {
    return request<{ message: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    })
  },

  resetPassword(data: {
    email: string
    token: string
    password: string
    passwordConfirmation: string
  }) {
    return request<{ message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(data),
    })
  },

  register(data: { name: string; email: string; password: string }) {
    return request<UserResource>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    })
  },

  registerWithLicense(data: { code: string; name: string; email: string; password: string }) {
    return request<UserResource>('/api/licenses/register', {
      method: 'POST',
      body: JSON.stringify(data),
    })
  },

  me() {
    return request<UserResource>('/api/users/me')
  },

  updateProfile(data: { name?: string; email?: string }) {
    return request<UserResource>('/api/users/profile', {
      method: 'PATCH',
      body: JSON.stringify(data),
    })
  },

  updatePassword(data: { currentPassword: string; password: string; passwordConfirmation: string }) {
    return request<{ message: string }>('/api/users/password', {
      method: 'PATCH',
      body: JSON.stringify(data),
    })
  },

  deleteAccount(password: string) {
    return request<{ message: string }>('/api/users/profile', {
      method: 'DELETE',
      body: JSON.stringify({ password }),
    })
  },

  logout() {
    return request<{ message: string }>('/api/auth/logout', { method: 'POST' })
  },

  // Uploads (R2 via Worker)
  uploadMerchantImage(file: File) {
    return uploadFile('/api/uploads/merchant', file, true)
  },

  uploadPaymentProof(file: File) {
    return uploadFile('/api/uploads/payment-proof', file, false)
  },

  // Public storefront (customer, no account)
  getStorefront(slug: string) {
    return request<StorefrontResource>(`/api/public/shops/${encodeURIComponent(slug)}`)
  },

  createPublicOrder(slug: string, body: CreateOrderBody) {
    return request<CreatedOrder>(`/api/public/shops/${encodeURIComponent(slug)}/orders`, {
      method: 'POST',
      ...json(body),
    })
  },

  trackOrder(token: string) {
    return request<PublicOrderResource>(`/api/public/orders/track/${encodeURIComponent(token)}`)
  },

  submitPaymentProof(token: string, paymentProofUrl: string, amountSen: number) {
    return request<PublicOrderResource>(`/api/public/orders/track/${encodeURIComponent(token)}/payment-proof`, {
      method: 'POST',
      ...json({ paymentProofUrl, amountSen }),
    })
  },

  // Merchant: shop
  getShop() {
    return request<ShopResource>('/api/merchant/shop')
  },

  updateShop(data: UpdateShopBody) {
    return request<ShopResource>('/api/merchant/shop', { method: 'PATCH', ...json(data) })
  },

  // Merchant: products
  listProducts() {
    return request<ProductResource[]>('/api/merchant/products')
  },

  createProduct(data: Record<string, unknown>) {
    return request<ProductResource>('/api/merchant/products', { method: 'POST', ...json(data) })
  },

  updateProduct(id: number, data: Record<string, unknown>) {
    return request<ProductResource>(`/api/merchant/products/${id}`, { method: 'PATCH', ...json(data) })
  },

  deleteProduct(id: number) {
    return request<void>(`/api/merchant/products/${id}`, { method: 'DELETE' })
  },

  // Merchant: orders
  listOrders(params: Record<string, string | number | undefined> = {}) {
    return requestPaginated<OrderResource>(`/api/merchant/orders${ordersQuery({ page: 1, perPage: 20, ...params })}`)
  },

  orderSummary(params: Record<string, string | number | undefined> = {}) {
    return request<OrderSummaryResource>(`/api/merchant/orders/summary${ordersQuery(params)}`)
  },

  getOrder(id: number) {
    return request<OrderResource>(`/api/merchant/orders/${id}`)
  },

  updateOrder(
    id: number,
    data: {
      paymentStatus?: PaymentStatus
      orderStatus?: OrderStatus
      amountPaidSen?: number
      paymentProofUrl?: string | null
    },
  ) {
    return request<OrderResource>(`/api/merchant/orders/${id}`, { method: 'PATCH', ...json(data) })
  },

  reviewOrderPayment(
    orderId: number,
    paymentId: number,
    data: { status: 'approved' | 'rejected'; rejectionReason?: string | null },
  ) {
    return request<OrderResource>(`/api/merchant/orders/${orderId}/payments/${paymentId}`, {
      method: 'PATCH',
      ...json(data),
    })
  },

  // Merchant: dashboard / subscription
  merchantDashboard() {
    return request<MerchantDashboardResource>('/api/merchant/dashboard')
  },

  mySubscription() {
    return request<MerchantSubscriptionResource | null>('/api/merchant/subscription')
  },

  subscriptionPlans() {
    return request<SubscriptionPlanResource[]>('/api/merchant/subscription/plans')
  },

  // Admin Global
  adminDashboard() {
    return request<AdminDashboardResource>('/api/admin/dashboard')
  },

  adminMerchants(page = 1, perPage = 20) {
    return requestPaginated<AdminMerchantResource>(`/api/admin/merchants?page=${page}&perPage=${perPage}`)
  },

  setShopActive(shopId: number, isActive: boolean) {
    return request<ShopResource>(`/api/admin/merchants/${shopId}/shop-status`, {
      method: 'PATCH',
      ...json({ isActive }),
    })
  },

  assignPlan(shopId: number, planId: number) {
    return request<MerchantSubscriptionResource>(`/api/admin/merchants/${shopId}/assign-plan`, {
      method: 'POST',
      ...json({ planId }),
    })
  },

  extendSubscription(shopId: number, days: number) {
    return request<MerchantSubscriptionResource>(`/api/admin/merchants/${shopId}/extend-subscription`, {
      method: 'POST',
      ...json({ days }),
    })
  },

  setSubscriptionStatus(shopId: number, status: MerchantSubscriptionResource['status']) {
    return request<MerchantSubscriptionResource>(`/api/admin/merchants/${shopId}/subscription-status`, {
      method: 'PATCH',
      ...json({ status }),
    })
  },

  listAllPlans() {
    return request<SubscriptionPlanResource[]>('/api/admin/plans')
  },

  createPlan(data: { name: string; description?: string | null; priceSen: number; durationDays: number; isActive?: boolean }) {
    return request<SubscriptionPlanResource>('/api/admin/plans', { method: 'POST', ...json(data) })
  },

  updatePlan(id: number, data: Partial<{ name: string; description: string | null; priceSen: number; durationDays: number; isActive: boolean }>) {
    return request<SubscriptionPlanResource>(`/api/admin/plans/${id}`, { method: 'PATCH', ...json(data) })
  },

  deletePlan(id: number) {
    return request<void>(`/api/admin/plans/${id}`, { method: 'DELETE' })
  },
}

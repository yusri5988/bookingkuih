import { Hono } from 'hono'
import type { AppEnv } from '@/app/Env'
import { auth, requireRole } from '@/app/Middleware/Auth'
import { ShopController } from '@/app/Controllers/ShopController'
import { ProductController } from '@/app/Controllers/ProductController'
import { OrderController } from '@/app/Controllers/OrderController'
import { DashboardController } from '@/app/Controllers/DashboardController'
import { SubscriptionController } from '@/app/Controllers/SubscriptionController'

/**
 * Merchant (Admin Peniaga) routes — mounted at `/api/merchant`.
 * Every route requires a merchant account; services scope all data to
 * the authenticated owner's own shop.
 */
const merchantRoutes = new Hono<AppEnv>()

merchantRoutes.use('*', auth, requireRole('merchant'))

// Shop profile
merchantRoutes.get('/shop', ...ShopController.showMine)
merchantRoutes.patch('/shop', ...ShopController.updateMine)

// Products
merchantRoutes.get('/products', ...ProductController.index)
merchantRoutes.post('/products', ...ProductController.store)
merchantRoutes.patch('/products/:id', ...ProductController.update)
merchantRoutes.delete('/products/:id', ...ProductController.destroy)

// Orders and statuses
merchantRoutes.get('/orders', ...OrderController.index)
merchantRoutes.get('/orders/summary', ...OrderController.summary)
merchantRoutes.get('/orders/:id', ...OrderController.show)
merchantRoutes.patch('/orders/:id', ...OrderController.update)
merchantRoutes.patch('/orders/:id/payments/:paymentId', ...OrderController.reviewPayment)

// Dashboard
merchantRoutes.get('/dashboard', ...DashboardController.merchant)

// SaaS subscription (read for merchant; managed by Admin Global)
merchantRoutes.get('/subscription', ...SubscriptionController.mine)
merchantRoutes.get('/subscription/plans', ...SubscriptionController.plans)

export default merchantRoutes

import { Hono } from 'hono'
import type { AppEnv } from '@/app/Env'
import { auth, requireRole } from '@/app/Middleware/Auth'
import { AdminController } from '@/app/Controllers/AdminController'

/**
 * Admin Global (platform) routes — mounted at `/api/admin`.
 */
const adminRoutes = new Hono<AppEnv>()

adminRoutes.use('*', auth, requireRole('admin'))

adminRoutes.get('/dashboard', ...AdminController.dashboard)
adminRoutes.get('/merchants', ...AdminController.merchants)
adminRoutes.patch('/merchants/:id/shop-status', ...AdminController.setShopActive)
adminRoutes.post('/merchants/:id/assign-plan', ...AdminController.assignPlan)
adminRoutes.post('/merchants/:id/extend-subscription', ...AdminController.extendSubscription)
adminRoutes.patch('/merchants/:id/subscription-status', ...AdminController.setSubscriptionStatus)

adminRoutes.get('/plans', ...AdminController.listPlans)
adminRoutes.post('/plans', ...AdminController.createPlan)
adminRoutes.patch('/plans/:id', ...AdminController.updatePlan)
adminRoutes.delete('/plans/:id', ...AdminController.deletePlan)

export default adminRoutes

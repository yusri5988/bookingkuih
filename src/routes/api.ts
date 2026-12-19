import { Hono } from 'hono'
import type { AppEnv } from '@/app/Env'
import { database } from '@/app/Middleware/Database'
import authRoutes from '@/routes/auth'
import usersRoutes from '@/routes/users'
import merchantRoutes from '@/routes/merchant'
import adminRoutes from '@/routes/admin'
import publicRoutes from '@/routes/public'
import uploadsRoutes from '@/routes/uploads'
import licenseRoutes from '@/routes/licenses'
import webhookRoutes from '@/routes/webhooks'

/**
 * API routes — mounted at `/api` in `src/app/app.ts`.
 * Sub-routers are mounted per module.
 */
const api = new Hono<AppEnv>()

api.use('*', database)

api.get('/', (c) => c.json({ message: 'API v1', docs: '/api/users' }))

api.route('/auth', authRoutes)
api.route('/users', usersRoutes)
api.route('/merchant', merchantRoutes)
api.route('/admin', adminRoutes)
api.route('/public', publicRoutes)
api.route('/uploads', uploadsRoutes)
api.route('/licenses', licenseRoutes)
api.route('/webhooks', webhookRoutes)

export default api

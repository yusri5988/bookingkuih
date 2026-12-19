import { factory, authServiceFrom } from '@/app/Services/AppServiceProvider'
import {
  loginUserRequest,
  requestPasswordResetRequest,
  resetPasswordRequest,
  storeUserRequest,
} from '@/app/Requests/UserRequest'
import { withData } from '@/helpers/response'

const login = factory.createHandlers(loginUserRequest, async (c) => {
  const { email, password } = c.req.valid('json')
  const token = await authServiceFrom(c.var.db!, c.env).login(email, password)
  return withData({ token })
})

const register = factory.createHandlers(storeUserRequest, async (c) => {
  const user = await authServiceFrom(c.var.db!, c.env).register(c.req.valid('json'))
  return withData(user, 201)
})

const requestPasswordReset = factory.createHandlers(requestPasswordResetRequest, async (c) => {
  const { email } = c.req.valid('json')
  await authServiceFrom(c.var.db!, c.env).requestPasswordReset(email, new URL(c.req.url).origin)
  return withData({ message: 'If an account exists for this email, a reset link will be sent.' })
})

const resetPassword = factory.createHandlers(resetPasswordRequest, async (c) => {
  const { email, token, password } = c.req.valid('json')
  await authServiceFrom(c.var.db!, c.env).resetPassword(email, token, password)
  return withData({ message: 'Password reset successfully. Please log in with your new password.' })
})

const logout = factory.createHandlers(async (c) => {
  const user = c.get('user')!
  const sessionId = c.get('authSessionId')!
  await authServiceFrom(c.var.db!, c.env).logout(user.id, sessionId)
  return withData({ message: 'Logged out.' })
})

export const AuthController = { login, register, requestPasswordReset, resetPassword, logout }

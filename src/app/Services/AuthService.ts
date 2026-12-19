import { sign, verify } from 'hono/jwt'
import { AuthenticationException } from '@/app/Exceptions/AuthenticationException'
import { ValidationException } from '@/app/Exceptions/ValidationException'
import { NotFoundException } from '@/app/Exceptions/NotFoundException'
import type { AuthRepositoryContract } from '@/app/Repositories/AuthRepository'
import type { UserResource } from '@/app/Models/User'
import { UserService } from '@/app/Services/UserService'
import type { EmailService } from '@/app/Services/EmailService'
import { authConfig } from '@/config/app'

type AuthenticatedIdentity = {
  user: UserResource
  sessionId: string
}

export class AuthService {
  constructor(
    private userService: UserService,
    private authRepository: AuthRepositoryContract,
    private secret: string,
    private emailService: Pick<EmailService, 'sendPasswordResetEmail'>
  ) {}

  async register(data: { name: string; email: string; password: string }): Promise<UserResource> {
    return this.userService.create(data)
  }

  async login(email: string, password: string): Promise<string> {
    this.assertSecretConfigured()
    const user = await this.userService.authenticate(email, password)
    const sessionId = crypto.randomUUID()
    const expiresAt = new Date(Date.now() + authConfig.jwtTtlSeconds * 1000)

    await this.authRepository.createSession({
      id: sessionId,
      userId: user.id,
      expiresAt,
    })

    const token = await sign(
      {
        sub: String(user.id),
        jti: sessionId,
        exp: Math.floor(expiresAt.getTime() / 1000),
      },
      this.secret,
      'HS256'
    )

    return token
  }

  async authenticateToken(token: string): Promise<AuthenticatedIdentity> {
    this.assertSecretConfigured()

    let payload: Awaited<ReturnType<typeof verify>>
    try {
      payload = await verify(token, this.secret, 'HS256')
    } catch {
      throw new AuthenticationException('Invalid token.')
    }

    const userId = Number(payload.sub)
    const sessionId = typeof payload.jti === 'string' ? payload.jti : ''
    if (!Number.isSafeInteger(userId) || userId <= 0 || !sessionId) {
      throw new AuthenticationException('Invalid token.')
    }

    const session = await this.authRepository.findActiveSession(sessionId, userId, new Date())
    if (!session) throw new AuthenticationException('Invalid token.')

    try {
      const user = await this.userService.find(userId)
      return { user, sessionId }
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw new AuthenticationException('Invalid token.')
      }
      throw error
    }
  }

  async logout(userId: number, sessionId: string): Promise<void> {
    await this.authRepository.revokeSession(sessionId, userId, new Date())
  }

  async updatePassword(userId: number, currentPassword: string, password: string): Promise<void> {
    const passwordHash = await this.userService.preparePasswordChange(userId, currentPassword, password)
    const updated = await this.authRepository.updatePasswordAndRevokeSessions(
      userId,
      passwordHash,
      new Date()
    )
    if (!updated) throw new NotFoundException('User')
  }

  async requestPasswordReset(email: string, appOrigin: string): Promise<void> {
    const user = await this.userService.findRawByEmail(email)
    if (!user) return

    const token = this.generateResetToken()
    const tokenHash = await this.hashResetToken(token)
    const now = new Date()
    const expiresAt = new Date(now.getTime() + authConfig.passwordResetTtlSeconds * 1000)

    await this.authRepository.storePasswordResetToken(email, tokenHash, expiresAt, now)

    const resetUrl = new URL('/reset-password', appOrigin)
    resetUrl.searchParams.set('email', email)
    resetUrl.searchParams.set('token', token)

    try {
      await this.emailService.sendPasswordResetEmail(email, resetUrl.toString())
    } catch {
      // Keep the response identical for known and unknown email addresses.
      console.error('Cloudflare Email Service could not accept a password-reset email.')
      try {
        await this.authRepository.deletePasswordResetToken(email, tokenHash)
      } catch {
        console.error('Could not remove an unsent password-reset token.')
      }
    }
  }

  async resetPassword(email: string, token: string, password: string): Promise<void> {
    const tokenHash = await this.hashResetToken(token)
    const passwordHash = await this.userService.hashPassword(password)
    const changed = await this.authRepository.completePasswordReset(
      email,
      tokenHash,
      passwordHash,
      new Date()
    )
    if (!changed) {
      throw new ValidationException({ token: ['The reset link is invalid or has expired.'] })
    }
  }

  async deleteUserAndRevokeSessions(userId: number, password: string): Promise<void> {
    const user = await this.userService.findRaw(userId)
    if (!user) throw new NotFoundException('User')
    if (!(await this.userService.verifyPassword(password, user.passwordHash))) {
      throw new ValidationException({ password: ['The password is incorrect.'] })
    }
    const deleted = await this.authRepository.deleteUserAndRevokeSessions(userId)
    if (!deleted) throw new NotFoundException('User')
  }

  private assertSecretConfigured(): void {
    if (!this.secret) throw new Error('JWT_SECRET is not configured.')
  }

  private generateResetToken(): string {
    const bytes = crypto.getRandomValues(new Uint8Array(32))
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  }

  private async hashResetToken(token: string): Promise<string> {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
  }
}

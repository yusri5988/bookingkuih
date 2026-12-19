import { describe, expect, it, vi } from 'vitest'
import { ValidationException } from '@/app/Exceptions/ValidationException'
import type { User } from '@/app/Models/User'
import type { AuthRepositoryContract } from '@/app/Repositories/AuthRepository'
import { AuthService } from '@/app/Services/AuthService'
import type { EmailService } from '@/app/Services/EmailService'
import { UserService } from '@/app/Services/UserService'

const user: User = {
  id: 7,
  name: 'Test Merchant',
  email: 'merchant@example.test',
  passwordHash: 'old-password-hash',
  role: 'merchant',
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
}

function repositoryStub(overrides: Partial<AuthRepositoryContract> = {}): AuthRepositoryContract {
  return {
    storePasswordResetToken: vi.fn().mockResolvedValue(undefined),
    deletePasswordResetToken: vi.fn().mockResolvedValue(undefined),
    completePasswordReset: vi.fn().mockResolvedValue(true),
    ...overrides,
  } as unknown as AuthRepositoryContract
}

function userServiceStub(
  overrides: Partial<Pick<UserService, 'findRawByEmail' | 'hashPassword'>> = {}
): UserService {
  return {
    findRawByEmail: vi.fn().mockResolvedValue(user),
    hashPassword: vi.fn(async (password: string) => `hashed:${password}`),
    ...overrides,
  } as unknown as UserService
}

function service(
  repository: AuthRepositoryContract,
  sender: Pick<EmailService, 'sendPasswordResetEmail'>,
  users = userServiceStub()
): AuthService {
  return new AuthService(users, repository, 'test-secret', sender)
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

describe('AuthService password reset', () => {
  it('does not reveal or send anything when the email is unknown', async () => {
    const repository = repositoryStub()
    const sender = { sendPasswordResetEmail: vi.fn().mockResolvedValue(undefined) }
    const users = userServiceStub({ findRawByEmail: vi.fn().mockResolvedValue(undefined) })

    await expect(service(repository, sender, users).requestPasswordReset(
      'missing@example.test',
      'https://bookingkuih.example.test'
    )).resolves.toBeUndefined()

    expect(repository.storePasswordResetToken).not.toHaveBeenCalled()
    expect(sender.sendPasswordResetEmail).not.toHaveBeenCalled()
  })

  it('sends a one-time link while storing only the token hash', async () => {
    const repository = repositoryStub()
    const sender = { sendPasswordResetEmail: vi.fn().mockResolvedValue(undefined) }

    await service(repository, sender).requestPasswordReset(
      user.email,
      'https://bookingkuih.example.test'
    )

    const stored = vi.mocked(repository.storePasswordResetToken).mock.calls[0]
    const sent = sender.sendPasswordResetEmail.mock.calls[0]
    expect(stored).toBeDefined()
    expect(sent).toBeDefined()
    const [email, tokenHash, expiresAt] = stored!
    const [recipient, resetUrl] = sent!
    const link = new URL(resetUrl)
    const token = link.searchParams.get('token')!

    expect(email).toBe(user.email)
    expect(token).toMatch(/^[0-9a-f]{64}$/)
    expect(tokenHash).toBe(await sha256Hex(token))
    expect(tokenHash).not.toBe(token)
    expect(expiresAt.getTime()).toBeGreaterThan(Date.now())
    expect(link.origin).toBe('https://bookingkuih.example.test')
    expect(link.pathname).toBe('/reset-password')
    expect(link.searchParams.get('email')).toBe(user.email)
    expect(recipient).toBe(user.email)
    expect(resetUrl).toContain(token)
  })

  it('updates the password through the repository and rejects an expired or reused link', async () => {
    const repository = repositoryStub({ completePasswordReset: vi.fn().mockResolvedValue(true) })
    const sender = { sendPasswordResetEmail: vi.fn().mockResolvedValue(undefined) }
    const users = userServiceStub({ hashPassword: vi.fn(async () => 'hashed:new-password') })
    const auth = service(repository, sender, users)
    const token = 'a'.repeat(64)

    await auth.resetPassword(user.email, token, 'new-password')
    const complete = vi.mocked(repository.completePasswordReset)
    expect(complete).toHaveBeenCalledWith(
      user.email,
      await sha256Hex(token),
      'hashed:new-password',
      expect.any(Date)
    )

    complete.mockResolvedValueOnce(false)
    await expect(auth.resetPassword(user.email, token, 'new-password'))
      .rejects.toBeInstanceOf(ValidationException)
  })

  it('removes the new token if Cloudflare rejects the email send', async () => {
    const repository = repositoryStub()
    const sender = {
      sendPasswordResetEmail: vi.fn().mockRejectedValue(new Error('send failed')),
    }

    await expect(service(repository, sender).requestPasswordReset(
      user.email,
      'https://bookingkuih.example.test'
    )).resolves.toBeUndefined()

    const stored = vi.mocked(repository.storePasswordResetToken).mock.calls[0]
    expect(stored).toBeDefined()
    expect(repository.deletePasswordResetToken).toHaveBeenCalledWith(user.email, stored![1])
  })
})

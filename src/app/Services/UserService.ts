import type { UserRepositoryContract } from '@/app/Repositories/UserRepository'
import { ValidationException } from '@/app/Exceptions/ValidationException'
import { NotFoundException } from '@/app/Exceptions/NotFoundException'
import { AuthenticationException } from '@/app/Exceptions/AuthenticationException'
import { DuplicateUserEmailError } from '@/app/Exceptions/DuplicateUserEmailError'
import type { User, UserResource } from '@/app/Models/User'

/**
 * Service — holds business logic. Controllers stay thin:
 * they parse/validate input, call a Service, and format the response.
 */
export class UserService {
  constructor(private userRepository: UserRepositoryContract) {}

  /** Map a User row to the safe API shape (never leaks passwordHash). */
  toResource(user: User): UserResource {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt.toISOString(),
    }
  }

  async paginate(page: number, perPage: number): Promise<{
    data: UserResource[]
    meta: { total: number; page: number; perPage: number }
  }> {
    const result = await this.userRepository.paginate(page, perPage)
    return {
      data: result.rows.map((row) => this.toResource(row)),
      meta: { total: result.total, page, perPage },
    }
  }

  async find(id: number): Promise<UserResource> {
    const user = await this.userRepository.findById(id)
    if (!user) throw new NotFoundException('User')
    return this.toResource(user)
  }

  /** Returns the raw User row (with passwordHash) for internal service use. */
  async findRaw(id: number): Promise<User> {
    const user = await this.userRepository.findById(id)
    if (!user) throw new NotFoundException('User')
    return user
  }

  /** Returns a raw user row for account recovery without exposing it to HTTP. */
  async findRawByEmail(email: string): Promise<User | undefined> {
    return this.userRepository.findByEmail(email)
  }

  async authenticate(email: string, password: string): Promise<UserResource> {
    const user = await this.userRepository.findByEmail(email)
    if (!user || !(await this.verifyPassword(password, user.passwordHash))) {
      throw new AuthenticationException()
    }

    return this.toResource(user)
  }

  /**
   * Self-registration creates a merchant (peniaga) account by default;
   * Admin Global accounts are seeded/admin-created with an explicit role.
   */
  async create(
    data: { name: string; email: string; password: string },
    role: User['role'] = 'merchant',
  ): Promise<UserResource> {
    const existing = await this.userRepository.findByEmail(data.email)
    if (existing) {
      throw new ValidationException({ email: ['Email is already taken.'] })
    }

    const passwordHash = await this.hashPassword(data.password)
    try {
      const user = await this.userRepository.create({
        name: data.name,
        email: data.email,
        passwordHash,
        role,
      })
      return this.toResource(user)
    } catch (error) {
      if (error instanceof DuplicateUserEmailError) {
        throw new ValidationException({ email: ['Email is already taken.'] })
      }
      throw error
    }
  }

  async updateProfile(id: number, data: { name?: string; email?: string }): Promise<UserResource> {
    const user = await this.userRepository.findById(id)
    if (!user) throw new NotFoundException('User')
    if (data.email && data.email !== user.email && (await this.userRepository.findByEmail(data.email))) {
      throw new ValidationException({ email: ['Email is already taken.'] })
    }
    let updated: User | undefined
    try {
      updated = await this.userRepository.update(id, data)
    } catch (error) {
      if (error instanceof DuplicateUserEmailError) {
        throw new ValidationException({ email: ['Email is already taken.'] })
      }
      throw error
    }
    if (!updated) throw new NotFoundException('User')
    return this.toResource(updated)
  }

  async preparePasswordChange(id: number, currentPassword: string, password: string): Promise<string> {
    const user = await this.userRepository.findById(id)
    if (!user) throw new NotFoundException('User')
    if (!(await this.verifyPassword(currentPassword, user.passwordHash))) {
      throw new ValidationException({ currentPassword: ['The current password is incorrect.'] })
    }
    return this.hashPassword(password)
  }

  /** PBKDF2 password hashing using Workers Web Crypto. */
  async hashPassword(password: string): Promise<string> {
    const iterations = 100_000
    const salt = crypto.getRandomValues(new Uint8Array(16))
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    )
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
      key,
      256
    )

    return `pbkdf2$${iterations}$${this.toBase64Url(salt)}$${this.toBase64Url(new Uint8Array(bits))}`
  }

  async verifyPassword(password: string, encoded: string): Promise<boolean> {
    const [algorithm, iterationValue, saltValue, hashValue] = encoded.split('$')
    if (algorithm !== 'pbkdf2' || !iterationValue || !saltValue || !hashValue) return false

    const iterations = Number(iterationValue)
    if (!Number.isSafeInteger(iterations) || iterations < 100_000 || iterations > 1_000_000) return false

    try {
      const salt = this.fromBase64Url(saltValue)
      const expected = this.fromBase64Url(hashValue)
      const key = await crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(password),
        'PBKDF2',
        false,
        ['deriveBits']
      )
      const actual = new Uint8Array(
        await crypto.subtle.deriveBits(
          { name: 'PBKDF2', salt: salt as BufferSource, iterations, hash: 'SHA-256' },
          key,
          expected.byteLength * 8
        )
      )

      if (actual.byteLength !== expected.byteLength) return false
      let diff = 0
      for (let i = 0; i < actual.byteLength; i++) {
        diff |= actual[i]! ^ expected[i]!
      }
      return diff === 0
    } catch {
      return false
    }
  }

  private toBase64Url(bytes: Uint8Array): string {
    let binary = ''
    for (const byte of bytes) binary += String.fromCharCode(byte)
    return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
  }

  private fromBase64Url(value: string): Uint8Array {
    const padded = value.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat((4 - (value.length % 4)) % 4)
    const binary = atob(padded)
    return Uint8Array.from(binary, (character) => character.charCodeAt(0))
  }
}

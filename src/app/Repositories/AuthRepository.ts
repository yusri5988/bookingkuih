import { and, eq, gt, isNull } from 'drizzle-orm'
import type { Database } from '@/database/client'
import { authSessions, passwordResetTokens, users } from '@/database/schema'
import type { AuthSessionRow, NewAuthSessionRow } from '@/database/schema'

type Db = Database

export interface AuthRepositoryContract {
  createSession(data: NewAuthSessionRow): Promise<AuthSessionRow>
  findActiveSession(id: string, userId: number, now: Date): Promise<AuthSessionRow | undefined>
  revokeSession(id: string, userId: number, revokedAt: Date): Promise<void>
  storePasswordResetToken(email: string, tokenHash: string, expiresAt: Date, createdAt: Date): Promise<void>
  deletePasswordResetToken(email: string, tokenHash: string): Promise<void>
  completePasswordReset(email: string, tokenHash: string, passwordHash: string, changedAt: Date): Promise<boolean>
  updatePasswordAndRevokeSessions(
    userId: number,
    passwordHash: string,
    changedAt: Date
  ): Promise<boolean>
  deleteUserAndRevokeSessions(userId: number): Promise<boolean>
}

export class AuthRepository implements AuthRepositoryContract {
  constructor(private db: Db) {}

  async createSession(data: NewAuthSessionRow): Promise<AuthSessionRow> {
    const [row] = await this.db.insert(authSessions).values(data).returning()
    if (!row) throw new Error('Auth session insert returned no row.')
    return row
  }

  async findActiveSession(id: string, userId: number, now: Date): Promise<AuthSessionRow | undefined> {
    const rows = await this.db
      .select()
      .from(authSessions)
      .where(
        and(
          eq(authSessions.id, id),
          eq(authSessions.userId, userId),
          isNull(authSessions.revokedAt),
          gt(authSessions.expiresAt, now)
        )
      )
      .limit(1)
    return rows[0]
  }

  async revokeSession(id: string, userId: number, revokedAt: Date): Promise<void> {
    await this.db
      .update(authSessions)
      .set({ revokedAt })
      .where(and(eq(authSessions.id, id), eq(authSessions.userId, userId)))
  }

  async storePasswordResetToken(
    email: string,
    tokenHash: string,
    expiresAt: Date,
    createdAt: Date
  ): Promise<void> {
    await this.db
      .insert(passwordResetTokens)
      .values({ email, tokenHash, expiresAt, createdAt })
      .onConflictDoUpdate({
        target: passwordResetTokens.email,
        set: { tokenHash, expiresAt, createdAt },
      })
  }

  async deletePasswordResetToken(email: string, tokenHash: string): Promise<void> {
    await this.db
      .delete(passwordResetTokens)
      .where(and(eq(passwordResetTokens.email, email), eq(passwordResetTokens.tokenHash, tokenHash)))
  }

  async completePasswordReset(
    email: string,
    tokenHash: string,
    passwordHash: string,
    changedAt: Date
  ): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const consumed = await tx
        .delete(passwordResetTokens)
        .where(
          and(
            eq(passwordResetTokens.email, email),
            eq(passwordResetTokens.tokenHash, tokenHash),
            gt(passwordResetTokens.expiresAt, changedAt)
          )
        )
        .returning({ email: passwordResetTokens.email })
      if (consumed.length !== 1) return false

      const updatedUsers = await tx
        .update(users)
        .set({ passwordHash, updatedAt: changedAt })
        .where(eq(users.email, email))
        .returning({ id: users.id })
      const user = updatedUsers[0]
      if (!user) return false

      await tx
        .update(authSessions)
        .set({ revokedAt: changedAt })
        .where(and(eq(authSessions.userId, user.id), isNull(authSessions.revokedAt)))

      return true
    })
  }

  async updatePasswordAndRevokeSessions(
    userId: number,
    passwordHash: string,
    changedAt: Date
  ): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const updatedUsers = await tx
        .update(users)
        .set({ passwordHash, updatedAt: changedAt })
        .where(eq(users.id, userId))
        .returning({ id: users.id })
      await tx
        .update(authSessions)
        .set({ revokedAt: changedAt })
        .where(and(eq(authSessions.userId, userId), isNull(authSessions.revokedAt)))

      return updatedUsers.length === 1
    })
  }

  async deleteUserAndRevokeSessions(userId: number): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      await tx
        .update(authSessions)
        .set({ revokedAt: new Date() })
        .where(and(eq(authSessions.userId, userId), isNull(authSessions.revokedAt)))
      const deletedUsers = await tx
        .delete(users)
        .where(eq(users.id, userId))
        .returning({ id: users.id })

      return deletedUsers.length === 1
    })
  }
}

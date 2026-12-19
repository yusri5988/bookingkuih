/**
 * App configuration — equivalent to Laravel's config/app.php.
 * Sensitive values (like JWT_SECRET) come from Cloudflare secrets, not here.
 */
export const authConfig = {
  jwtTtlSeconds: 60 * 60 * 24, // 24h
  passwordResetTtlSeconds: 60 * 30, // 30m
} as const

export const emailConfig = {
  passwordResetFrom: {
    email: 'noreply@thebrainlogic.com',
    name: 'BookingKuih',
  },
} as const

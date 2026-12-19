import type { Context } from 'hono'
import type { AppEnv } from '@/app/Env'
import { shopServiceFrom } from '@/app/Services/AppServiceProvider'

/** Resolve (creating on first use) the authenticated merchant's own shop. */
export async function merchantShopFor(c: Context<AppEnv>) {
  const user = c.get('user')!
  return shopServiceFrom(c.var.db!).getMine(user)
}

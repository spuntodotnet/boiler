'use server'

import { SubscribeInput } from './server/schemas'
import { newsletter } from './server/services'

export type SubscribeState = { ok: boolean; message: string } | null

// The form's server action: same Zod schema and same service as
// POST /api/newsletter.
export async function subscribe(_prev: SubscribeState, formData: FormData): Promise<SubscribeState> {
  const parsed = SubscribeInput.safeParse({ email: formData.get('email') })
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]!.message }
  const count = await newsletter.subscribe(parsed.data.email)
  return { ok: true, message: `Subscribed (${count} subscriber${count > 1 ? 's' : ''}).` }
}

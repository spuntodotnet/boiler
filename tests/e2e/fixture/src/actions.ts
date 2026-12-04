'use server'

import { getContext } from '@spunto/boiler'
import type { FixtureEnv } from './app'
import { notes } from './notes'

// Posted from /notes (signed in) or /private (redirects visitors): the request's
// context — its middleware's user — is there, and the action only runs if the
// route renders.
export async function writeNote() {
  notes.by = getContext<FixtureEnv>().var.user ?? '(nobody)'
  notes.count++
}

export async function failNote(): Promise<void> {
  throw new Error('boom: in a server action')
}

'use server'

import { getContext, redirect } from '@spunto/boiler'
import { setCookie } from 'hono/cookie'
import type { FixtureEnv } from './app'
import { left, notes } from './notes'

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

/** Sets a cookie on the response, as a sign-in or a preference would. */
export async function rememberNote() {
  setCookie(getContext(), 'remembered', String(++left.count), { path: '/' })
}

/** Counts, then sends the browser to /b (post, then get). */
export async function writeAndLeave() {
  left.count++
  redirect('/b')
}

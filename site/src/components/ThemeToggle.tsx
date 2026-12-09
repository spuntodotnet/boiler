'use client'

import { MoonIcon, SunIcon } from 'lucide-react'

/** Light or dark, kept in localStorage; the script in the layout's <head> applies it before the first paint.
 *  Without JavaScript the page follows the system's preference, from that same script… or stays light. */
export function ThemeToggle() {
  function toggle() {
    const dark = document.documentElement.classList.toggle('dark')
    localStorage.setItem('theme', dark ? 'dark' : 'light')
  }
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Switch between light and dark"
      title="Light / dark"
      className="flex h-9 w-9 items-center justify-center rounded-md transition-colors hover:text-surface-foreground"
    >
      {/* both drawn by the server, CSS shows the one that applies: no flash, no state */}
      <MoonIcon className="h-4 w-4 dark:hidden" />
      <SunIcon className="hidden h-4 w-4 dark:block" />
    </button>
  )
}

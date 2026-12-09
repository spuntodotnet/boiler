'use client'

import { useNavigation } from '@spunto/boiler/navigation'

/** A thin bar at the top of the window while the next page is on its way. */
export function Progress() {
  const { pending } = useNavigation()
  return <div className="progress" data-active={pending || undefined} aria-hidden="true" />
}

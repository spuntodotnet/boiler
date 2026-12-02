'use client'

import { ProductHome } from '@spunto/brand-kit/home'

// The home page is an edition of Spunto's brand kit (`@spunto/brand-kit`, its
// `boiler` product): its words, figures and links are decided there, in
// coderhammer/spunto (packages/brand-kit/src/home/editions/boiler.json).
// Changing this page is a new edition and a new version of the kit, then its
// bump here. It draws 3D scenes and reacts to the viewport: a client component.
export function Home() {
  return <ProductHome product="boiler" locale="en" />
}

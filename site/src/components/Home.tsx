'use client'

import { HomeEditionView } from '@spunto/brand-kit/home'
import { HOME } from '../home'

// The home page: our edition (../home.ts), drawn by the brand kit's sections. Its words, figures and links
// change in home.ts, here. The site is in English and its links stay on it (`href` left as is). It draws 3D
// scenes and reacts to the viewport: a client component.
export function Home() {
  return <HomeEditionView edition={HOME} locale="en" />
}

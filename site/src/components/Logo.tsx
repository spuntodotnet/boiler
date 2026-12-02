import { SpuntoLogo } from '@spunto/design-system/brand'
import { paint } from '../brand'

/** Spunto's mark in Boiler's paint: the signal tile, the field ink. */
export function Logo(props: { size?: number }) {
  return <SpuntoLogo variant="glyph" paint={{ tile: paint.signal, ink: paint.field }} size={props.size ?? 28} />
}

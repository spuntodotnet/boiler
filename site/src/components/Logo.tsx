import { SpuntoLogo } from '@spunto/design-system/brand'

/** Spunto's mark in Boiler's tone: copper on cast iron. */
export function Logo(props: { size?: number }) {
  return <SpuntoLogo variant="glyph" tone="boiler" size={props.size ?? 28} />
}

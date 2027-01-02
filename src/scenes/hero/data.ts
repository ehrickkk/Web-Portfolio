import type { CardWords } from './card'

/** Where he stands in About, in pixels from the upper left corner of the window. Size 1 is a photo 840 pixels wide. */
export interface Him {
  x: number
  y: number
  size: number
}

/** What the hero needs from the page. */
export interface HeroData extends CardWords {
  /** lower edge of the menu and height of the two lines at the bottom, in pixels */
  room(): { bar: number; foot: number }
  /** his place in About, where the camera move ends */
  him(): Him
  /** About has been seen: his arms are crossed when the visitor comes back */
  crossed(): boolean
}

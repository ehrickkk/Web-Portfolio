import type { CardWords } from './card'

/** What the hero needs from the page. */
export interface HeroData extends CardWords {
  /** lower edge of the menu and height of the two lines at the bottom, in pixels */
  room(): { bar: number; foot: number }
  /** height of the window without the bars of a phone */
  tall(): number
}

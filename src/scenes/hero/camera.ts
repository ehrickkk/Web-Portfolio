import { clamp, mix, ramp } from '../shared/math'
import type { PinsCamera } from './pins'
import type { Plan } from './plan'
import type { FlatWord } from './words'

/** The photo of About: where things are in it, in pixels of the photo at size 1. */
const PHOTO = {
  width: 840,
  height: 1344,
  /** middle of his head */
  head: 378,
  /** the ID card on his chest */
  card: { x: 378.7, y: 730.6, width: 97.2 },
  /** the photo starts left of his place */
  left: 42,
} as const

/**
 * Where he stands in About. The same numbers as in the About section. H is the height of the window without the bars of
 * a phone: they are gone when the visitor arrives there, and he must reach the lower edge.
 */
function placeInAbout({ width: W }: Plan, H: number) {
  const narrow = W <= 820
  const short = H < 560 && W > 560
  const phone = narrow && !short
  const size = phone ? 0.505 * Math.min(1, H / 844) : 0.735 * Math.min(H / 832, W / 1440)
  const middle = phone ? W / 2 : (W * 742) / 1440
  const top = phone ? 246 : (74 * H) / 832
  return {
    size,
    phone,
    x: middle - PHOTO.head * size,
    y: phone ? top - 125 * size : Math.max(top - 125 * size, H - 1342 * size),
  }
}

/** All layers of the hero, from back to front. */
export interface Layers {
  /** cream page with the photo of About */
  page: HTMLElement
  first: HTMLImageElement
  last: HTMLImageElement
  suit: HTMLElement
  /** the strip behind the bars of a phone, dark like the suit */
  below: HTMLElement
  words: [FlatWord, FlatWord]
  /** a copy of the words on top, that fades from cream to dark */
  copies: [FlatWord, FlatWord]
  pins: HTMLElement | null
  card: HTMLElement
}

/**
 * The camera moves back from the hero to About: the black page turns out to be his suit, seen from very close.
 * Only positions, sizes and opacity change here, so nothing is drawn again. 0 is the hero, 1 is About.
 */
export class Camera {
  private seen = false
  place = 0
  private tallest = 0
  private plan: Plan | null = null
  private readonly layers: Layers
  private readonly calm: boolean
  private readonly tall: () => number

  /** tall: the height of the window without the bars of a phone */
  constructor(layers: Layers, calm: boolean, tall: () => number) {
    this.layers = layers
    this.calm = calm
    this.tall = tall
  }

  /** About has been seen: coming back, his arms are crossed. The photo for it is loaded only now. Used from step 3 on. */
  set folded(seen: boolean) {
    this.seen = seen
    const { last } = this.layers
    if (seen && last.dataset.src) {
      last.src = last.dataset.src
      delete last.dataset.src
    }
  }

  /**
   * left: where the two words begin now. Gives back what the pins need. scrolled: only then the bars of a phone can have
   * changed. They come and go inside some apps, and on the way he only grows with them.
   */
  move(place: number, plan: Plan, left: [number, number], scrolled = true): PinsCamera {
    this.place = place
    const { layers, calm } = this
    const away = place > 0.001
    if (!away || plan !== this.plan) this.tallest = 0 // at the start, and in a new window
    this.plan = plan
    if (scrolled || !this.tallest) this.tallest = Math.max(this.tallest, this.tall(), plan.height)
    const about = placeInAbout(plan, this.tallest)
    const s = about.size

    // The ID card is the fixed point: from its place in the hero to its place on his chest.
    const { cx, cy, w } = plan.card
    const start = (w * 1.35) / (PHOTO.card.width * s)
    const eased = calm ? 1 : ramp(0, 0.8, place)
    const zoom = Math.pow(start, 1 - eased)
    const f = (zoom - 1) / (start - 1)
    const chest = [about.x + PHOTO.card.x * s, about.y + PHOTO.card.y * s]
    const x = chest[0] + (cx - chest[0]) * f
    const y = chest[1] + (cy - chest[1]) * f

    this.movePhoto(x, y, s, zoom)
    layers.last.style.opacity = this.seen ? String(calm ? 1 : ramp(0.73, 0.8, place)) : '0'
    const gray = calm ? 0 : 1 - ramp(0.5, 0.88, place)
    layers.page.style.filter = away && gray ? `grayscale(${gray.toFixed(3)})` : '' // the first colour is his face

    // Suit, card and strap get smaller with the camera, and give way to the same things in the photo.
    const fade = calm ? ramp(0.35, 0.65, place) : 0
    const size = zoom / start
    layers.card.style.transform = calm ? '' : `translate(${x - cx * size}px,${y - cy * size}px) scale(${size})`
    const suit = calm ? 1 - fade : 1 - ramp(0.01, 0.09, place)
    show(layers.suit, suit)
    show(layers.below, suit)
    show(layers.card, calm ? 1 - fade : 1 - ramp(0.3, 0.42, place))

    const names = this.names(place, plan, about, left)
    this.moveFlat(names, plan, away, fade)
    if (layers.pins) layers.pins.style.opacity = String(1 - fade)
    const { upright } = plan
    return {
      eric: names.eric,
      lor: names.lor,
      gone: calm ? 0 : upright ? ramp(0.05, 0.22, place) : names.out,
      paper: ramp(0.02, 0.2, place),
      dark: calm || upright ? 0 : ramp(0.4, 0.64, place),
    }
  }

  private movePhoto(x: number, y: number, s: number, zoom: number) {
    for (const photo of [this.layers.first, this.layers.last]) {
      photo.style.width = `${PHOTO.width * s}px`
      photo.style.height = `${PHOTO.height * s}px`
      const left = x - (PHOTO.card.x + PHOTO.left) * s * zoom
      photo.style.transform = `translate(${left}px,${y - PHOTO.card.y * s * zoom}px) scale(${zoom})`
    }
  }

  /** The cut name becomes complete and stands beside his head. Then it goes. */
  private names(place: number, plan: Plan, about: ReturnType<typeof placeInAbout>, left: [number, number]) {
    const { width: W, height: H, cap, top, words } = plan
    const { phone, size: s } = about
    const half = 100 * s // half of his head, with some air
    const head = about.x + PHOTO.head * s
    const margin = phone ? 22 : 58
    const [eric, lor] = words.map((w) => w.width / cap)
    const capThere = phone
      ? cap
      : Math.min((head - half - margin) / eric, (W - margin - head - half) / lor, H * 0.26)
    const t = this.calm ? 0 : ramp(0.02, 0.62, place)
    const size = mix(cap, capThere, t) / cap
    const topThere = phone ? top : Math.max(H < 560 ? 66 : 94, about.y + 292 * s - capThere / 2)
    const y = mix(top, topThere, t) - top * size
    const ericThere = phone ? left[0] : Math.max(margin, (head - half - eric * capThere) * 0.5 + margin * 0.5)
    const lorThere = phone
      ? left[1]
      : head + half + Math.max(0, (W - margin - head - half - lor * capThere) * 0.5)
    const at = (now: number, there: number): [number, number, number] => [mix(now, there, t) - now * size, y, size]
    return {
      eric: at(left[0], ericThere),
      lor: at(left[1], lorThere),
      out: this.calm ? 0 : phone ? ramp(0.12, 0.34, place) : ramp(0.7, 0.88, place),
    }
  }

  /** The flat letters, for browsers without 3D. A copy on top fades from the cream of the hero to the dark of the page. */
  private moveFlat(names: ReturnType<Camera['names']>, plan: Plan, away: boolean, fade: number) {
    const { out } = names
    const copy = away ? (plan.upright ? 1 : 1 - ramp(0.02, 0.15, this.place)) : 0
    const { cap, top, height } = plan
    ;[names.eric, names.lor].forEach(([x, y, size], i) => {
      const gone = out >= 1 || fade >= 1
      for (const word of [this.layers.words[i], this.layers.copies[i]]) {
        word.outside.style.transform = away ? `translate(${x}px,${y}px) scale(${size})` : ''
        word.outside.style.clipPath = out
          ? `inset(${top - cap * 0.04}px -9999px ${height - top - cap * 1.04}px)`
          : ''
        word.inside.style.transform = out ? `translateY(${-out * cap * 1.1}px)` : ''
      }
      const word = this.layers.words[i].outside.style
      word.visibility = gone ? 'hidden' : ''
      word.opacity = String(1 - fade)
      word.mixBlendMode = away ? 'difference' : ''
      const over = this.layers.copies[i].outside.style
      over.visibility = copy && !gone ? 'visible' : 'hidden'
      over.opacity = String(clamp(copy - fade))
    })
  }
}

function show(element: HTMLElement, opacity: number) {
  element.style.opacity = String(opacity)
  element.style.visibility = opacity ? '' : 'hidden'
}

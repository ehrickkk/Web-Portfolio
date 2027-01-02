import first from './img/about-first.webp'
import crossed from './img/about-crossed.webp'
import css from './hero.module.css'
import type { Layers } from './camera'
import { flatWord, type FlatWord } from './words'

const box = (parent: HTMLElement, className: string) => {
  const element = document.createElement('div')
  element.className = className
  parent.append(element)
  return element
}
const canvas = (parent: HTMLElement) => {
  const element = document.createElement('canvas')
  parent.append(element)
  return element
}
const pair = (parent: HTMLElement, className: string): [FlatWord, FlatWord] => [
  flatWord(parent, className),
  flatWord(parent, className),
]

export interface HeroLayers extends Layers {
  root: HTMLElement
  /** makes the whole scene visible: in one step, or softly */
  show(softly?: boolean): void
}

/** The page of About behind the suit. The photo with crossed arms is only loaded when About has been seen. */
function makePage(root: HTMLElement) {
  const page = box(root, css.page)
  const photo = (src: string, soon: boolean) => {
    const image = new Image()
    image.alt = ''
    image.decoding = 'async'
    if (soon) image.src = src
    else image.dataset.src = src
    page.append(image)
    return image
  }
  return { page, first: photo(first, true), crossed: photo(crossed, false) }
}

const makeRoot = (host: HTMLElement) => {
  const root = box(host, css.layers)
  root.style.visibility = 'hidden'
  root.setAttribute('aria-hidden', 'true')
  return root
}

const finish = (root: HTMLElement, layers: Layers): HeroLayers => ({
  ...layers,
  root,
  show(softly) {
    root.style.visibility = ''
    layers.page.style.visibility = 'visible'
    if (softly) root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: 'ease-out' })
  },
})

/** Three canvases: the suit, the pins and the card. Each has its own graphics context. */
export function layersWith3D(host: HTMLElement) {
  const root = makeRoot(host)
  root.classList.add(css.pins)
  const page = makePage(root)
  const suit = canvas(root)
  const below = box(root, css.below)
  const pins = canvas(root)
  const words = pair(root, css.word)
  const copies = pair(root, `${css.word} ${css.copy}`)
  const card = canvas(root)
  return { layers: finish(root, { ...page, suit, below, pins, words, copies, card }), suit, pins, card }
}

/** The same picture without 3D: the suit, flat letters and a picture of the card. */
export function layersStanding(host: HTMLElement) {
  const root = makeRoot(host)
  const page = makePage(root)
  const suit = box(root, css.suit)
  const below = box(root, css.below)
  const words = pair(root, css.word)
  const copies = pair(root, `${css.word} ${css.copy}`)
  const card = box(root, css.cardLayer)
  const flatCard = box(card, css.flatCard)
  return { layers: finish(root, { ...page, suit, below, pins: null, words, copies, card }), flatCard }
}

export const setUpright = (layers: HeroLayers, upright: boolean) => layers.root.classList.toggle(css.upright, upright)

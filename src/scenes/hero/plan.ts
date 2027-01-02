import { clamp } from '../shared/math'
import { CUT, setWord, WORD_SPACE, type Word } from './letters'

export const WORDS = ['ERIC', 'LOR'] as const

/** Where everything in the hero stands. All numbers are part of the approved look. */
export interface Plan {
  width: number
  height: number
  /** upright, like a phone */
  upright: boolean
  /** height and top of the letters */
  cap: number
  top: number
  /** space between the words and the card */
  clear: number
  words: [Word, Word]
  /** outer ends of the two words */
  outer: [number, number]
  /** inner ends of the two words: when the card hangs between them, and when they stand together */
  apart: [number, number]
  together: [number, number]
  /** hidden: a small window with very large text has no room for the card */
  card: { w: number; cx: number; cy: number; strap: number; hidden: boolean }
}

/** A card smaller than this says nothing any more. */
const SMALLEST_CARD = 48

/** bar: lower edge of the menu. foot: height of the two lines at the bottom. */
export function planHero(width: number, height: number, bar: number, foot: number): Plan {
  const W = width
  const H = height
  const f = foot + clamp(H * 0.04, 16, 40)
  const [eric, lor] = WORDS.map((w) => setWord(w, 1).width)

  if (W / H < 0.9) {
    // Phones: the complete name at the top, left and right of the strap, and the card below it.
    const margin = W * 0.05
    const clear = clamp(W * 0.03, 10, 24)
    const widest = Math.min(W * 0.63, (H - bar - f - W * 0.36) / 1.72, 600)
    const w = Math.max(SMALLEST_CARD, widest)
    const strap = clamp(w * 0.155, 26, 58)
    const room = W - 2 * margin - strap - 2 * clear
    const cap = room / (eric + lor)
    const top = bar + Math.max(8, H * 0.012)
    const below = top + cap
    const high = below + w * 1.035
    const low = (below + H - f) / 2 + w * 0.14
    return finish({
      width, height, upright: true, cap, top, clear,
      outer: [margin, W - margin],
      card: {
        w,
        strap,
        cx: margin + eric * cap + clear + strap / 2,
        cy: low < high ? low : high + (low - high) * 0.45,
        hidden: widest < SMALLEST_CARD,
      },
    })
  }

  // Computers: the card in the middle, the words out to the edges of the window, where the first E and the last R are cut.
  const w = Math.min(W * 0.2, H * 0.335, 470)
  const clear = clamp(W * 0.026, 18, 56)
  const room = W - w - 2 * clear
  const middle = (bar + H - f) / 2 + H * 0.004
  const cap = Math.min(room / (eric + lor - CUT[0] - CUT[1]), Math.min(H * 0.48, (H - bar - f) * 0.9))
  const left = -CUT[0] * cap
  const right = W + CUT[1] * cap
  const [e, l] = WORDS.map((t) => setWord(t, cap).width)
  return finish({
    width, height, upright: false, cap, top: middle - cap / 2, clear,
    outer: [left, right],
    card: { w, strap: 0, cx: (left + e + right - l) / 2, cy: middle + w * 0.02, hidden: false },
  })
}

function finish(p: Omit<Plan, 'words' | 'apart' | 'together'>): Plan {
  const words: [Word, Word] = [setWord('ERIC', p.cap), setWord('LOR', p.cap)]
  const [e, l] = words.map((w) => w.width)
  const space = WORD_SPACE * p.cap
  const start = p.width / 2 - (e + space + l) / 2
  return {
    ...p,
    words,
    apart: [p.outer[0] + e, p.outer[1] - l],
    together: [start + e, start + e + space],
  }
}

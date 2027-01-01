import { GLYPHS, type Letter } from './glyphs'

/** Space between two letters, in letter heights. */
const GAPS: Record<string, number> = { ER: 0.085, RI: 0.07, IC: 0.072, LO: 0.012, OR: 0.08 }
/** Space between ERIC and LOR while they stand together as one name. */
export const WORD_SPACE = 0.5
/** How much of the first E and the last R the edge of the window takes. The E loses exactly its stem: three bars stay, like the E in the mark. */
export const CUT = [0.195, 0.19] as const

export interface PlacedLetter {
  path: string
  x: number
  width: number
}

/** The letters of a word, in letter heights. */
export function lettersOf(word: string): PlacedLetter[] {
  let x = 0
  return [...word].map((c, i) => {
    const { path, width } = GLYPHS[c as Letter]
    const placed = { path, x, width }
    x += width + (GAPS[c + (word[i + 1] ?? '')] ?? 0)
    return placed
  })
}

export interface Word {
  path: string
  width: number
}

/** A word as one outline at letter height `cap`, in pixels. */
export function setWord(word: string, cap: number): Word {
  const letters = lettersOf(word)
  const last = letters[letters.length - 1]
  const path = letters
    .map((l) => {
      let i = 0
      return l.path.replace(/-?\d+(?:\.\d+)?/g, (v) =>
        String(+(i++ % 2 ? +v * cap : +v * cap + l.x * cap).toFixed(2)),
      )
    })
    .join('')
  return { path, width: (last.x + last.width) * cap }
}

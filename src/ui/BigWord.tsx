import css from './BigWord.module.css'

/** how far the first letter stands away from the edge in the font, in parts of its size. Most letters: 0.06 */
const EDGE: Record<string, number> = { A: 0.01, C: 0.03, G: 0.03, J: 0.015, O: 0.03, Q: 0.03, S: 0.03, T: 0.015, U: 0.05, V: 0.01, W: 0.01, X: 0.01, Y: 0.01, Z: 0.02 }

/** A word in Boldonse. It is exactly as high as its capitals (--cap), and its first letter begins exactly at the edge. */
export function BigWord({ children }: { children: string }) {
  return (
    <span className={css.word} style={{ marginLeft: `${-(EDGE[children[0]] ?? 0.06)}em` }}>
      {children}
    </span>
  )
}

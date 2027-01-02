import { clamp, mix } from '../shared/math'

type Point = readonly [x: number, y: number, ...rest: number[]]

/** Left and right edge of some lines between two heights of the window, or nothing if no line passes there. */
export class Span {
  private left = Infinity
  private right = -Infinity
  private readonly from: number
  private readonly to: number

  constructor(from: number, to: number) {
    this.from = from
    this.to = to
  }

  /** A line with a width. Only its part between the two heights counts: exact, so the words are pushed without jumps. */
  add(a: Point, b: Point, width = 0) {
    const [low, high] = a[1] < b[1] ? [a, b] : [b, a]
    if (high[1] < this.from || low[1] > this.to) return
    for (const y of [this.from, this.to]) {
      const x = mix(low[0], high[0], clamp((y - low[1]) / (high[1] - low[1] || 1)))
      this.left = Math.min(this.left, x - width / 2)
      this.right = Math.max(this.right, x + width / 2)
    }
  }

  get edges(): [left: number, right: number] | null {
    return this.right < this.left ? null : [this.left, this.right]
  }
}

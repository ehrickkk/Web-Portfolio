const PICTURES = 9
/** milliseconds for one picture: from here on it is slow, and very slow */
const SLOW = 25
const VERY_SLOW = 60
const LOWEST = 0.5

/**
 * How sharp the suit is drawn. A slow computer gets fewer pixels while something moves, never a stuttering card.
 * At rest it is always sharp. If fewer pixels do not help, the sharper picture comes back.
 */
export class Pace {
  private readonly best: number
  private moving: number
  private times: number[] = []
  private before = { time: 0, sharpness: 1 }
  private done = false

  constructor(best: number) {
    this.best = this.moving = best
  }

  /** Pixels for each CSS pixel, for the next picture. took: real milliseconds since the last one, or 0. */
  next(took: number, moving: boolean): number {
    if (moving && took && took < 1500 && !this.done) this.measure(took)
    return moving ? this.moving : this.best
  }

  private measure(took: number) {
    this.times.push(took)
    if (this.times.length < PICTURES) return
    // The middle one, so a single slow picture changes nothing.
    const time = this.times.sort((a, b) => a - b)[PICTURES >> 1]
    this.times = []
    if (time < SLOW) return
    if (this.before.time && time > this.before.time * 0.85) {
      this.done = true
      this.moving = this.before.sharpness
    } else if (this.moving <= LOWEST) this.done = true
    else {
      this.before = { time, sharpness: this.moving }
      this.moving = Math.max(LOWEST, this.moving * (time > VERY_SLOW ? 0.5 : 0.7))
    }
  }
}

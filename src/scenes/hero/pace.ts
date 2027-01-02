const PICTURES = 9
/** milliseconds for one picture: from here on it is slow, and very slow */
const SLOW = 25
const VERY_SLOW = 60
/** never less than this part of the pixels across */
const LOWEST = 0.35
/** seconds of rest before everything is sharp again. Changing the sharpness costs time, so not after every small pause */
const REST = 0.7

/**
 * How sharp suit, pins and card are drawn: 1 is sharp. A slow device gets fewer pixels while something moves, never a
 * stuttering card. At rest everything is always sharp. If fewer pixels do not help, the sharper picture comes back.
 * One rule for all three, because they share one graphics card.
 */
export class Pace {
  private moving = 1
  private times: number[] = []
  private before = { time: 0, part: 1 }
  private done = false
  private rested = REST

  /** The part of the pixels for the next picture. took: real milliseconds since the last one, or 0. */
  next(took: number, moves: boolean): number {
    if (moves) {
      this.rested = 0
      if (took && took < 1500 && !this.done) this.measure(took)
    } else this.rested += took / 1000
    return this.waits ? this.moving : 1
  }

  /** Something has just moved, so the sharp picture is still to come. */
  get waits(): boolean {
    return this.rested < REST && this.moving < 1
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
      this.moving = this.before.part
    } else if (this.moving <= LOWEST) this.done = true
    else {
      this.before = { time, part: this.moving }
      this.moving = Math.max(LOWEST, this.moving * (time > VERY_SLOW ? 0.5 : 0.7))
    }
  }
}

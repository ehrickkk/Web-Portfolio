/** so many pictures are measured before anything is decided */
const PICTURES = 12
/** milliseconds for one picture: from here on it does not look smooth, and here it is very slow */
const SLOW = 21
const VERY_SLOW = 60
/** how much of the pixels across, from sharp to coarse */
const PARTS = [1, 0.7, 0.5, 0.35]
/** seconds of rest before everything is sharp again. Changing the sharpness costs time, so not after every small pause */
const REST = 0.7
/** After so many smooth measurements (about 4 seconds) it tries a sharper picture. If that fails, the next try comes much later */
const PATIENCE = 20
const LATER = 3

/**
 * How sharp suit, pins and card are drawn: 1 is sharp. A slow device gets fewer pixels while something moves, never a
 * stuttering card. At rest everything is always sharp. If nothing makes it smooth, the sharpest picture stays that is
 * nearly as fast as the fastest. And if the device was only busy for a moment, it finds its way back to sharp. One rule
 * for all three, because they share one graphics card.
 */
export class Pace {
  private level = 0
  private times: number[] = []
  /** milliseconds for one picture at each level that was tried */
  private found: number[] = []
  /** everything was tried, and nothing was smooth */
  private done = false
  private smooth = 0
  private patience = PATIENCE
  /** the level to go back to, if the sharper one is slow */
  private back = 0
  private rested = REST

  /** The part of the pixels for the next picture. took: real milliseconds since the last one, or 0. */
  next(took: number, moves: boolean): number {
    if (moves) {
      this.rested = 0
      if (took && took < 1500) this.measure(took)
    } else this.rested += took / 1000
    return this.waits ? PARTS[this.level] : 1
  }

  /** Something has just moved, so the sharp picture is still to come. */
  get waits(): boolean {
    return this.rested < REST && this.level > 0
  }

  private measure(took: number) {
    this.times.push(took)
    if (this.times.length < PICTURES) return
    // The average, because a phone shows a picture that needs 25 ms after 17 or after 33. Without the two slowest: a
    // single slow picture changes nothing.
    const usual = this.times.sort((a, b) => a - b).slice(0, -2)
    const time = usual.reduce((sum, t) => sum + t, 0) / usual.length
    this.times = []
    if (time < SLOW) {
      if (this.back) {
        this.back = 0
        this.found = []
        this.done = false
      }
      if (++this.smooth > this.patience && this.level) {
        this.smooth = 0
        this.back = this.level--
      }
      return
    }
    const first = this.smooth > 0
    this.smooth = 0
    if (this.back) {
      this.level = this.back
      this.back = 0
      this.patience *= LATER
      return
    }
    // The first slow one after a smooth time is half from before, or only a short disturbance.
    if (first || this.done) return
    this.found[this.level] = time
    const last = PARTS.length - 1
    if (this.level < last) this.level = Math.min(last, this.level + (time > VERY_SLOW ? 2 : 1))
    else {
      const best = Math.min(...this.found.filter(Boolean))
      this.level = this.found.findIndex((t) => t <= best * 1.1)
      this.done = true
    }
  }
}

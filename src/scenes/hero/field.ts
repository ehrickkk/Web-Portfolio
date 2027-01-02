import { clamp, ramp } from '../shared/math'
import { lettersOf } from './letters'
import { WORDS, type Plan } from './plan'

const RIPPLE_SPEED = 620
/** the pins need this long to rise at the start, and the first one begins at once */
const RISE = 0.34
/** how quickly a pin rises and sinks. It sinks faster, so a letter in motion leaves no trace and stays readable */
const RISES = 25
const SINKS = 36
/** how little it swings afterwards (1 would be not at all) */
const FIRM = 0.8
/** No two pins are equally quick. Without this they would move like one plate. */
const KINDS = [0.86, 0.94, 1, 1.07, 1.15]
/** how far the edge of a fast letter slopes, in pins */
const SLOPE = 1

export interface Disturbance {
  pointer: { x: number; y: number } | null
  /** the card, if it moves: middle, size and direction */
  card: { x: number; y: number; w: number; h: number; cos: number; sin: number } | null
}
/** One word as pins. sum: for each row, how many pins are up to the left of a column. */
export interface Word {
  width: number
  sum: Float32Array
}
/** Where a word is, in columns. It travels freely, and stands on whole pins when it stops. */
interface Place {
  at: number
  /** from the true place to the whole pin */
  shift: number
  pin: number | null
  /** columns in one second */
  speed: number
}
type Step = [a: number, b: number, c: number, d: number]

/**
 * How high every pin stands. The pins stay where they are, and the letters travel under them like a shape under a cloth:
 * a pin follows the edge of a letter smoothly, so nothing jumps from pin to pin.
 */
export class PinField {
  rows = 0
  columns = 0
  /** size of a pin with its space, and the left edge of the first one */
  cell = 1
  left = 0
  /** between the two words */
  split = 0
  height = new Float32Array(0)
  private speed = new Float32Array(0)
  private target = new Float32Array(0)
  private kind = new Uint8Array(0)
  private delay: Float32Array | null = null
  private words: Word[] = []
  private places: Place[] = []
  private shape = ''
  private clock = 0
  private snap = true
  private awake = true
  private tip = { x: 0, y: 0, strength: 0 }
  private ripples: { x: number; y: number; age: number; strength: number }[] = []
  private plan!: Plan
  private readonly calm: boolean

  /** It needs size() before anything else. */
  constructor(calm: boolean) {
    this.calm = calm
  }

  size(plan: Plan, rows: number, words: Word[] = WORDS.map((w) => rasterize(w, rows))) {
    this.plan = plan
    this.rows = rows
    this.cell = plan.cap / rows
    // Pins also stand beside the window: cut letters come back complete when the camera moves back.
    const beside = Math.ceil(rows * 0.62) + 2
    this.columns = Math.ceil(plan.width / this.cell) + beside * 2
    this.left = -beside * this.cell
    this.words = words
    const count = this.columns * rows
    this.height = new Float32Array(count)
    this.speed = new Float32Array(count)
    this.target = new Float32Array(count)
    this.kind = new Uint8Array(count).map((_, i) => this.chance(i) % KINDS.length)
    this.settle()
  }

  /** the same number for the same pin, from 0 to 16 */
  private chance(i: number): number {
    return ((i % this.columns) * 73 + ((i / this.columns) | 0) * 151) % 17
  }

  /** The pins rise one after the other, like a wave from the middle to the sides. */
  start() {
    this.settle()
    this.height.fill(0)
    this.speed.fill(0)
    const { together, width } = this.plan
    const middle = (together[0] + together[1]) / 2
    this.delay = this.height.map((_, i) => {
      const x = this.left + (i % this.columns) * this.cell
      return (Math.abs(x - middle) / width) * 0.95 + (this.chance(i) / 17) * 0.05
    })
    this.clock = 0
  }

  /** In the next step, every pin is at once where it belongs. */
  settle() {
    this.delay = null
    this.places = []
    this.shape = ''
    this.ripples = []
    this.tip.strength = 0
    this.snap = true
    this.awake = true
  }

  ripple(x: number, y: number, strength: number) {
    this.ripples.push({ x, y, age: 0, strength })
    this.awake = true
  }

  /** lefts: where the two words begin now, in pixels. Says whether the heights changed, and whether anything still moves. */
  step(seconds: number, lefts: [number, number], { pointer, card }: Disturbance): { changed: boolean; busy: boolean } {
    const travels = this.travel(seconds, lefts)
    for (const r of this.ripples) r.age += seconds
    this.ripples = this.ripples.filter((r) => r.age < 2)
    const touches = this.feel(seconds, this.calm ? null : pointer)
    if (travels || touches || card || this.ripples.length || this.delay) this.awake = true
    if (!this.awake) return { changed: false, busy: false }
    this.clock += seconds
    if (this.delay && this.clock > 1.3) this.delay = null
    const restless = this.move(seconds, card)
    const first = this.snap
    this.snap = false
    this.awake = restless || travels || touches || !!this.delay || this.ripples.length > 0
    return { changed: true, busy: this.awake && !first }
  }

  // ---------------------------------------------------------------- the letters

  /** Moves the words over the pins. Says whether they are still on their way. */
  private travel(seconds: number, lefts: [number, number]): boolean {
    let busy = false
    if (!this.places.length) {
      this.places = lefts.map((x) => {
        const at = (x - this.left) / this.cell
        return { at, pin: Math.round(at), shift: Math.round(at) - at, speed: 0 }
      })
    } else
      this.places.forEach((p, i) => {
        const at = (lefts[i] - this.left) / this.cell
        const speed = seconds ? Math.abs(at - p.at) / seconds : 0
        p.at = at
        p.speed += (speed - p.speed) * (1 - Math.exp(-seconds * 20))
        // Slower than a tenth of a pin in a second is standing. Then it moves the last bit to a whole pin.
        if (speed > 0.1) p.pin = null
        else if (p.pin === null || Math.abs(p.pin - at) > 0.6) p.pin = Math.round(at)
        const goal = p.pin === null ? 0 : p.pin - at
        p.shift += (goal - p.shift) * (1 - Math.exp(-seconds * 9))
        if (p.pin !== null && Math.abs(goal - p.shift) < 0.004) p.shift = goal
        if (p.speed < 0.05) p.speed = 0
        if (p.speed || p.shift !== goal || p.pin === null) busy = true
      })
    this.lay()
    return busy
  }

  /** How high the letters want every pin. */
  private lay() {
    const { columns, rows, target, places, words } = this
    const now = places.map((p) => {
      const u = p.pin !== null && p.shift === p.pin - p.at ? p.pin : p.at + p.shift
      return { u, slope: (SLOPE * p.speed) / (p.speed + 14) }
    })
    const shape = now.map((n) => `${n.u} ${n.slope}`).join()
    if (shape === this.shape) return
    this.shape = shape
    target.fill(0)
    now.forEach(({ u, slope }, k) => {
      const { width, sum } = words[k]
      const half = 0.5 + slope
      const from = Math.max(0, Math.floor(u - slope))
      const to = Math.min(columns, Math.ceil(u + width + slope))
      /** the area of the letter in this row, up to here */
      const area = (r: number, x: number) => {
        const q = clamp(x, 0, width)
        const i = Math.min(width - 1, Math.floor(q))
        const o = r * (width + 1) + i
        return sum[o] + (sum[o + 1] - sum[o]) * (q - i)
      }
      for (let r = 0; r < rows; r++)
        for (let c = from; c < to; c++) {
          const m = c + 0.5 - u
          const covered = (area(r, m + half) - area(r, m - half)) / (2 * half)
          const i = r * columns + c
          if (covered > target[i]) target[i] = covered
        }
    })
    this.split = this.left + ((now[0].u + words[0].width + now[1].u) / 2) * this.cell
  }

  // ---------------------------------------------------------------- pointer, card and ripples

  /** A finger over the pins: it has some weight, so the hill under it glides instead of jumping. */
  private feel(seconds: number, pointer: Disturbance['pointer']): boolean {
    const { tip } = this
    if (pointer) {
      if (tip.strength < 0.01) Object.assign(tip, pointer)
      const ease = 1 - Math.exp(-seconds * 20)
      const [dx, dy] = [pointer.x - tip.x, pointer.y - tip.y]
      tip.x += dx * ease
      tip.y += dy * ease
      tip.strength += (1 - tip.strength) * (1 - Math.exp(-seconds * 8))
      if (tip.strength > 0.996) tip.strength = 1
      return Math.hypot(dx, dy) > 0.3 || tip.strength < 1
    }
    if (!tip.strength) return false
    tip.strength *= Math.exp(-seconds * 6)
    if (tip.strength < 0.01) tip.strength = 0
    return true
  }

  private move(seconds: number, card: Disturbance['card']): boolean {
    const { columns, cell, left, height, speed, target, delay, clock, kind, tip, ripples, plan } = this
    const { top, cap } = plan
    const reach = Math.max(cap * 0.34, cell * 7)
    const pressed = card && card.y + card.h > top && card.y - card.h < top + cap ? card : null
    const rises = KINDS.map((k) => spring(seconds, RISES * k, this.calm ? 1 : FIRM))
    const sinks = KINDS.map((k) => spring(seconds, SINKS * k, 1))
    const waves = ripples.map((r) => ({
      x: r.x,
      y: r.y,
      front: r.age * RIPPLE_SPEED,
      strength: r.strength * 0.55 * Math.exp(-r.age * 1.9) * ramp(0, 0.09, r.age),
    }))
    let restless = false
    for (let i = 0; i < height.length; i++) {
      const letter = target[i]
      if (!letter && !height[i] && !speed[i]) continue
      let goal = letter
      if (letter) {
        if (delay) goal *= ramp(0, RISE, clock - delay[i])
        const x = left + ((i % columns) + 0.5) * cell
        const y = top + (((i / columns) | 0) + 0.5) * cell
        if (tip.strength) {
          const a = x - tip.x
          const b = y - tip.y
          const q = (a * a + b * b) / (reach * reach)
          if (q < 1) goal += letter * 0.62 * tip.strength * (1 - q) * (1 - q)
        }
        for (const w of waves) {
          // A real wave: the pins go down a little before and after they rise.
          const d = Math.hypot(x - w.x, y - w.y) - w.front
          if (Math.abs(d) < 190) goal += letter * w.strength * Math.exp((-d * d) / 5600) * Math.cos(d * 0.032)
        }
        if (pressed) {
          const a = x - pressed.x
          const b = y - pressed.y
          const across = Math.abs(a * pressed.cos + b * pressed.sin) - pressed.w / 2
          const along = Math.abs(-a * pressed.sin + b * pressed.cos) - pressed.h / 2
          goal *= 0.22 + 0.78 * ramp(-cell, cell * 3, Math.max(across, along))
        }
      }
      if (this.snap) {
        height[i] = goal
        speed[i] = 0
        continue
      }
      const off = height[i] - goal
      const [a, b, c, d] = (off > 0 && !letter ? sinks : rises)[kind[i]]
      const v = speed[i]
      height[i] = goal + a * off + b * v
      speed[i] = c * off + d * v
      if (height[i] < 0) height[i] = speed[i] = 0
      if (Math.abs(height[i] - goal) + Math.abs(speed[i]) * 0.05 > 0.003) restless = true
      else {
        height[i] = goal
        speed[i] = 0
      }
    }
    return restless
  }
}

/**
 * One step of a damped spring, solved exactly. So the movement is the same at 30, 60 and 120 pictures per second, and
 * also when one picture comes late. Gives back how the distance and the speed continue.
 */
export function spring(seconds: number, quick: number, firm: number): Step {
  const e = Math.exp(-quick * firm * seconds)
  if (firm >= 1) return [e * (1 + quick * seconds), e * seconds, -e * quick * quick * seconds, e * (1 - quick * seconds)]
  const w = quick * Math.sqrt(1 - firm * firm)
  const cos = Math.cos(w * seconds)
  const sin = Math.sin(w * seconds)
  const k = (quick * firm) / w
  return [e * (cos + k * sin), (e * sin) / w, (-e * quick * quick * sin) / w, e * (cos - k * sin)]
}

/** Which pins belong to a word. */
function rasterize(word: string, N: number): Word {
  const fine = 6
  const letters = lettersOf(word)
  const starts = letters.map((l) => Math.round(l.x * N))
  const width = Math.ceil(starts[starts.length - 1] + letters[letters.length - 1].width * N)
  const canvas = document.createElement('canvas')
  canvas.width = width * fine
  canvas.height = N * fine
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('This browser cannot draw in 2D')
  letters.forEach((l, i) => {
    ctx.setTransform(N * fine, 0, 0, N * fine, starts[i] * fine, 0)
    ctx.fill(new Path2D(l.path))
  })
  const d = ctx.getImageData(0, 0, width * fine, N * fine).data
  const on = new Uint8Array(width * N)
  for (let r = 0; r < N; r++)
    for (let c = 0; c < width; c++) {
      let sum = 0
      for (let y = 0; y < fine; y++)
        for (let x = 0; x < fine; x++) sum += d[((r * fine + y) * width * fine + c * fine + x) * 4 + 3]
      on[r * width + c] = sum / (255 * fine * fine) > 0.5 ? 1 : 0
    }
  // No single pin sticks out of a round edge.
  for (let r = 1; r < N - 1; r++)
    for (let c = 1; c < width - 1; c++) {
      const i = r * width + c
      if (on[i] && !on[i - width] && !on[i + width] && on[i - 1] + on[i + 1] === 1) on[i] = 0
    }
  return { width, sum: addUp(on, width, N) }
}

export function addUp(on: Uint8Array, width: number, rows: number): Float32Array {
  const sum = new Float32Array((width + 1) * rows)
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < width; c++) sum[r * (width + 1) + c + 1] = sum[r * (width + 1) + c] + on[r * width + c]
  return sum
}

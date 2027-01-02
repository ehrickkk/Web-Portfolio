import { describe, expect, it } from 'vitest'
import { addUp, PinField, spring, type Word } from '../../src/scenes/hero/field.ts'
import { planHero } from '../../src/scenes/hero/plan.ts'

const ROWS = 16
/** two simple letters: a block of 20 pins, and one of 14 with a hole */
const block = (width: number, hole = false): Word => {
  const on = new Uint8Array(width * ROWS).fill(1)
  if (hole) for (let r = 4; r < 12; r++) for (let c = 4; c < width - 4; c++) on[r * width + c] = 0
  return { width, sum: addUp(on, width, ROWS) }
}
const plan = planHero(1280, 720, 80, 90)
function make(calm = false) {
  const field = new PinField(calm)
  field.size(plan, ROWS, [block(20), block(14, true)])
  return field
}
const NOTHING = { pointer: null, card: null }
/** the place of a word that begins at this column */
const at = (field: PinField, column: number) => field.left + column * field.cell
const up = (field: PinField) => field.height.reduce((n, h) => n + h, 0)
const sum = (word: Word) => Array.from({ length: ROWS }, (_, r) => word.sum[r * (word.width + 1) + word.width]).reduce((a, b) => a + b, 0)

describe('the pins', () => {
  it('stand completely up or down when the words stand still, wherever that is', () => {
    const field = make()
    field.step(1 / 60, [at(field, 30.37), at(field, 80.81)], NOTHING)
    expect(new Set(field.height)).toEqual(new Set([0, 1]))
    expect(up(field)).toBe(sum(block(20)) + sum(block(14, true)))
  })

  it('follow a moving letter without jumps, and end on whole pins', () => {
    const field = make()
    const words = (c: number): [number, number] => [at(field, 30 + c), at(field, 80)]
    field.step(1 / 60, words(0), NOTHING)
    let before = Float32Array.from(field.height)
    let biggest = 0
    let between = 0
    const look = () => {
      field.height.forEach((h, i) => {
        biggest = Math.max(biggest, Math.abs(h - before[i]))
        if (h > 0.05 && h < 0.95) between++
      })
      before = Float32Array.from(field.height)
    }
    // Four pins in one second: slowly enough to see every single step.
    for (let i = 1; i <= 60; i++) {
      field.step(1 / 60, words((4 * i) / 60), NOTHING)
      look()
    }
    expect(biggest, 'the largest change from one picture to the next').toBeLessThan(0.1)
    expect(between, 'pins on their way').toBeGreaterThan(200)
    let busy = true
    let pictures = 0
    for (; busy && pictures < 300; pictures++) busy = field.step(1 / 60, words(4), NOTHING).busy
    expect(pictures, 'comes to rest').toBeLessThan(90)
    expect(new Set(field.height)).toEqual(new Set([0, 1]))
    expect(field.height[34]).toBe(1)
    expect(field.height[33]).toBe(0)
  })

  it('move the same at 30, 60 and 120 pictures per second', () => {
    const after = [30, 60, 120].map((rate) => {
      const field = make()
      field.start()
      for (let i = 0; i < rate * 0.5; i++) field.step(1 / rate, plan.together, NOTHING)
      return up(field)
    })
    expect(after[0] / after[1]).toBeGreaterThan(0.93)
    expect(after[2] / after[1]).toBeLessThan(1.05)
  })

  it('stop on whole pins, also when a word stops between two of them', () => {
    for (const end of [34.37, 34.5, 34.81]) {
      const field = make()
      const words = (c: number): [number, number] => [at(field, c), at(field, 80)]
      for (let i = 0; i <= 30; i++) field.step(1 / 60, words(30 + ((end - 30) * i) / 30), NOTHING)
      let busy = true
      for (let i = 0; busy && i < 300; i++) busy = field.step(1 / 60, words(end), NOTHING).busy
      expect(busy).toBe(false)
      expect(new Set(field.height), `a stop at ${end}`).toEqual(new Set([0, 1]))
    }
  })

  it('rise like a wave from the middle, and are up before the card falls after 1.15 seconds', () => {
    const field = make()
    const lefts: [number, number] = [at(field, 40), at(field, 70)]
    field.start()
    field.step(0, lefts, NOTHING)
    expect(up(field)).toBe(0)
    for (let i = 0; i < 20; i++) field.step(1 / 60, lefts, NOTHING)
    const row = [...field.height.slice(0, field.columns)]
    expect(row[69 - 11], 'near the middle').toBeGreaterThan(row[41])
    for (let i = 20; i < 1.1 * 60; i++) field.step(1 / 60, lefts, NOTHING)
    expect(Math.min(...field.height.filter(Boolean)), 'all up').toBeGreaterThan(0.9)
    let busy = true
    for (let i = 0; busy && i < 120; i++) busy = field.step(1 / 60, lefts, NOTHING).busy
    expect(new Set(field.height)).toEqual(new Set([0, 1]))
  })

  it('lift under the pointer, glide along with it, and go down again', () => {
    const field = make()
    const words: [number, number] = [at(field, 30), at(field, 80)]
    const over = (c: number) => ({ pointer: { x: at(field, c), y: plan.top + plan.cap / 2 }, card: null })
    field.step(1 / 60, words, NOTHING)
    field.step(1 / 60, words, over(36))
    expect(Math.max(...field.height), 'not in one jump').toBeLessThan(1.05)
    for (let i = 0; i < 60; i++) field.step(1 / 60, words, over(36))
    expect(Math.max(...field.height)).toBeCloseTo(1.6, 1)
    expect(field.step(1 / 60, words, over(36)).busy, 'a still pointer needs no new pictures').toBe(false)
    /** the column of the highest pin */
    const top = () => field.height.indexOf(Math.max(...field.height)) % field.columns
    const tops = new Set([top()])
    for (let i = 0; i < 60; i++) {
      field.step(1 / 60, words, over(46))
      tops.add(top())
    }
    expect(top()).toBeGreaterThanOrEqual(45)
    expect([...tops].filter((c) => c > 37 && c < 45).length, 'the hill glides along, it does not jump').toBeGreaterThan(2)
    let busy = true
    for (let i = 0; busy && i < 300; i++) busy = field.step(1 / 60, words, NOTHING).busy
    expect(new Set(field.height)).toEqual(new Set([0, 1]))
  })

  it('pass on a ripple as a wave: pins go up and also a little down', () => {
    const field = make()
    const words: [number, number] = [at(field, 30), at(field, 80)]
    field.step(1 / 60, words, NOTHING)
    field.ripple(at(field, 25), plan.top + plan.cap / 2, 1)
    let [low, high] = [1, 1]
    let busy = true
    let time = 0
    for (; busy && time < 5; time += 1 / 60) {
      busy = field.step(1 / 60, words, NOTHING).busy
      for (let i = 0; i < field.height.length; i++) {
        if (!field.height[i]) continue
        low = Math.min(low, field.height[i])
        high = Math.max(high, field.height[i])
      }
    }
    expect(high).toBeGreaterThan(1.1)
    expect(low).toBeLessThan(0.95)
    expect(time, 'and then it is quiet').toBeLessThan(3)
    expect(new Set(field.height)).toEqual(new Set([0, 1]))
  })

  it('with reduced motion do not answer the pointer, and the card presses them softly', () => {
    const field = make(true)
    const words: [number, number] = [at(field, 30), at(field, 80)]
    field.step(1 / 60, words, NOTHING)
    const pointer = { x: at(field, 36), y: plan.top + plan.cap / 2 }
    for (let i = 0; i < 30; i++) field.step(1 / 60, words, { pointer, card: null })
    expect(Math.max(...field.height)).toBe(1)
    const card = { ...pointer, w: 60, h: 90, cos: 1, sin: 0 }
    field.step(1 / 60, words, { pointer: null, card })
    expect(Math.min(...field.height.filter(Boolean))).toBeGreaterThan(0.7)
    for (let i = 0; i < 60; i++) field.step(1 / 60, words, { pointer: null, card })
    expect(Math.min(...field.height.filter(Boolean))).toBeCloseTo(0.22, 1)
  })
})

describe('the spring', () => {
  const go = (rate: number, firm: number) => {
    const [a, b, c, d] = spring(1 / rate, 20, firm)
    let [x, v] = [1, 0]
    for (let i = 0; i < rate * 0.1; i++) [x, v] = [a * x + b * v, c * x + d * v]
    return x
  }
  it('is exact, so the number of pictures does not matter', () => {
    for (const firm of [0.6, 0.8, 1]) {
      expect(go(30, firm)).toBeCloseTo(go(240, firm), 6)
      expect(go(30, firm)).toBeCloseTo(go(10, firm), 6)
    }
  })
})

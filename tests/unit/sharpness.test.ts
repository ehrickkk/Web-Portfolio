import { describe, expect, it } from 'vitest'
import { Pace } from '../../src/scenes/hero/pace.ts'

const run = (pace: Pace, pictures: number, took: number | ((i: number) => number), moves = true) => {
  let last = 0
  for (let i = 0; i < pictures; i++) last = pace.next(typeof took === 'number' ? took : took(i), moves)
  return last
}
/** the fewest pixels in all these pictures */
const fewest = (pace: Pace, times: number[]) => Math.min(...times.map((took) => pace.next(took, true)))
/** A device that needs so long for a picture with this part of the pixels. */
const device = (pace: Pace, pictures: number, needs: (part: number) => number) => {
  let part = 1
  for (let i = 0; i < pictures; i++) part = pace.next(needs(part), true)
  return part
}

describe('how sharp suit, pins and card are', () => {
  it('stay sharp on a fast computer, also after a pause or one slow picture', () => {
    const pace = new Pace()
    expect(run(pace, 300, 16.7)).toBe(1)
    pace.next(0, false)
    expect(fewest(pace, Array.from({ length: 200 }, (_, i) => (i % 12 ? 16.7 : 300)))).toBe(1)
    expect(pace.waits).toBe(false)
  })
  it('have fewer pixels on a slow computer while something moves, and are sharp after a short rest', () => {
    const pace = new Pace()
    expect(run(pace, 12, 40)).toBe(0.7)
    expect(pace.next(40, false), 'not after every small pause').toBe(0.7)
    expect(pace.waits).toBe(true)
    expect(run(pace, 20, 40, false)).toBe(1)
    expect(pace.waits).toBe(false)
    expect(pace.next(20, true)).toBe(0.7)
  })
  it('a screen shows a picture of 25 ms after 17 or after 33: that is slow too', () => {
    const pace = new Pace()
    expect(run(pace, 12, (i) => (i % 2 ? 16.7 : 33.3))).toBe(0.7)
  })
  it('only as few pixels as needed', () => {
    expect(device(new Pace(), 200, (part) => 12 + 20 * part * part)).toBe(0.5)
    expect(device(new Pace(), 200, (part) => 8 + 20 * part * part)).toBe(0.7)
  })
  it('a very slow computer gets there quickly, but never below a third', () => {
    const pace = new Pace()
    expect(run(pace, 12, 200)).toBe(0.5)
    expect(run(pace, 12, 120)).toBe(0.35)
    expect(run(pace, 90, 70)).toBe(0.35)
  })
  it('try everything first, and give the sharp picture back if nothing helps', () => {
    const pace = new Pace()
    expect(device(pace, 60, () => 34)).toBe(1)
    expect(device(pace, 200, () => 34)).toBe(1)
  })
  it('take the sharpest picture that is nearly as fast as the fastest', () => {
    // half of the pixels help much, even fewer do not help any more
    expect(device(new Pace(), 200, (part) => 30 + 20 * Math.max(0, part - 0.5))).toBe(0.5)
  })
  it('a fast device that was busy for a moment finds its way back to sharp', () => {
    const short = new Pace()
    run(short, 30, 16.7)
    expect(fewest(short, [...Array<number>(8).fill(100), ...Array<number>(300).fill(16.7)]), 'a short one changes nothing').toBe(1)
    for (const [pictures, took] of [[3, 100], [30, 33], [40, 50], [8, 300]]) {
      const pace = new Pace()
      run(pace, pictures, took)
      expect(run(pace, 1200, 16.7), `${pictures} pictures of ${took} ms`).toBe(1)
    }
  })
  it('a slow device tries the sharper picture only now and then', () => {
    const pace = new Pace()
    const needs = (part: number) => (part > 0.7 ? 33 : 16.7)
    let part = 1
    let sharp = 0
    for (let i = 0; i < 60 * 60; i++) {
      part = pace.next(needs(part), true)
      if (part === 1) sharp++
    }
    expect(part).toBe(0.7)
    // the start, and three tries in one minute
    expect(sharp).toBeLessThanOrEqual(4 * 12)
  })
  it('a browser that never shows more than 30 pictures per second stays sharp after one search', () => {
    const pace = new Pace()
    run(pace, 48, 33.3)
    expect(fewest(pace, Array<number>(3000).fill(33.3))).toBe(1)
  })
  it('when a hot phone has cooled down, everything can be decided again', () => {
    const pace = new Pace()
    const hot = (part: number) => 30 + 20 * Math.max(0, part - 0.5)
    expect(device(pace, 60, hot)).toBe(0.5)
    expect(device(pace, 2000, () => 16.7)).toBe(1)
    expect(device(pace, 200, hot), 'hot again').toBe(0.5)
  })
  it('only an unbroken smooth time counts for a try', () => {
    const pace = new Pace()
    run(pace, 12, 33) // now 0.7
    run(pace, 15 * 12, 16.7)
    run(pace, 24, 33) // now 0.5
    expect(run(pace, 15 * 12, 16.7)).toBe(0.5)
    expect(run(pace, 6 * 12, 16.7)).toBe(0.7)
  })
})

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
      // 8 seconds of movement
      expect(run(pace, 480, 16.7), `${pictures} pictures of ${took} ms`).toBe(1)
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
    // the start, and two or three tries in one minute
    expect(sharp).toBeLessThanOrEqual(4 * 12)
  })
  it('a browser that never shows more than 30 pictures per second stays sharp after two searches', () => {
    const pace = new Pace()
    run(pace, 48, 33.3)
    expect(fewest(pace, Array<number>(5 * 12).fill(33.3)), 'after the first').toBe(1)
    run(pace, 5 * 12, 33.3)
    expect(fewest(pace, Array<number>(5000).fill(33.3)), 'after the second').toBe(1)
  })
  it('slow in every way while the page is loading: it is tried once more', () => {
    const pace = new Pace()
    run(pace, 48, 40)
    expect(device(pace, 400, (part) => 8 + 40 * part * part)).toBe(0.5)
  })
  it('also if fewer pixels helped a little then', () => {
    const pace = new Pace()
    device(pace, 48, (part) => (part > 0.7 ? 40 : part > 0.5 ? 36 : 33))
    expect(device(pace, 400, (part) => (part > 0.7 ? 40 : part > 0.5 ? 24 : 16.7))).toBe(0.5)
  })
  it('a fast device that is busy for a second every minute is sharp nearly all the time', () => {
    const pace = new Pace()
    let sharp = 0
    for (let second = 0; second < 600; second++) {
      const took = second % 60 ? 16.7 : 33
      for (let i = 0; i < 1000 / took; i++) if (pace.next(took, true) === 1) sharp += took / 1000
    }
    expect(sharp / 600).toBeGreaterThan(0.85)
  })
  it('a battery saver that ends is no reason to stay slow later', () => {
    const pace = new Pace()
    run(pace, 600, 33.3)
    run(pace, 600, 16.7)
    expect(device(pace, 200, (part) => 8 + 40 * part * part)).toBe(0.5)
  })
  it('movements with a heavy and a light part do not change the sharpness again and again', () => {
    for (const light of [0, 1, 6]) {
      const pace = new Pace()
      let [part, before, changes, time] = [1, 1, 0, 0]
      while (time < 300_000) {
        const heavy = time % ((2 + light) * 1000) < 2000
        const took = heavy ? [40, 24, 16.7][[1, 0.7, 0.5].indexOf(part)] ?? 16.7 : 16.7
        time += took
        part = pace.next(took, true)
        if (part !== before) changes++
        before = part
      }
      expect(changes, `in 5 minutes with ${light} s light`).toBeLessThanOrEqual(20)
    }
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

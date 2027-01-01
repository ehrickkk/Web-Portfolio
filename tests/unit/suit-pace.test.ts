import { describe, expect, it } from 'vitest'
import { Pace } from '../../src/scenes/hero/pace.ts'

const run = (pace: Pace, pictures: number, took: number | ((i: number) => number), moving = true) => {
  let last = 0
  for (let i = 0; i < pictures; i++) last = pace.next(typeof took === 'number' ? took : took(i), moving)
  return last
}

describe('how sharp the suit is', () => {
  it('stays sharp on a fast computer, also after a pause or one slow picture', () => {
    const pace = new Pace(1.5)
    expect(run(pace, 300, 16.7)).toBe(1.5)
    pace.next(0, false)
    expect(run(pace, 200, (i) => (i % 9 ? 16.7 : 300))).toBe(1.5)
  })
  it('has fewer pixels on a slow computer, but only while something moves', () => {
    const pace = new Pace(1.5)
    expect(run(pace, 9, 40)).toBeCloseTo(1.05)
    expect(pace.next(40, false)).toBe(1.5)
    expect(pace.next(20, true)).toBeCloseTo(1.05)
  })
  it('never goes below half, and a very slow computer gets there at once', () => {
    expect(run(new Pace(1), 9, 100)).toBe(0.5)
    const pace = new Pace(1.5)
    run(pace, 9, 200)
    run(pace, 9, 120)
    expect(run(pace, 9, 70)).toBe(0.5)
  })
  it('gives the sharp picture back if fewer pixels do not help', () => {
    const pace = new Pace(1.5)
    run(pace, 9, 40)
    expect(run(pace, 9, 39)).toBe(1.5)
    expect(run(pace, 90, 39)).toBe(1.5)
  })
})

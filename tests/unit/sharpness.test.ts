import { describe, expect, it } from 'vitest'
import { Pace } from '../../src/scenes/hero/pace.ts'

const run = (pace: Pace, pictures: number, took: number | ((i: number) => number), moves = true) => {
  let last = 0
  for (let i = 0; i < pictures; i++) last = pace.next(typeof took === 'number' ? took : took(i), moves)
  return last
}

describe('how sharp suit, pins and card are', () => {
  it('stay sharp on a fast computer, also after a pause or one slow picture', () => {
    const pace = new Pace()
    expect(run(pace, 300, 16.7)).toBe(1)
    pace.next(0, false)
    expect(run(pace, 200, (i) => (i % 9 ? 16.7 : 300))).toBe(1)
    expect(pace.waits).toBe(false)
  })
  it('have fewer pixels on a slow computer while something moves, and are sharp after a short rest', () => {
    const pace = new Pace()
    expect(run(pace, 9, 40)).toBeCloseTo(0.7)
    expect(pace.next(40, false), 'not after every small pause').toBeCloseTo(0.7)
    expect(pace.waits).toBe(true)
    expect(run(pace, 20, 40, false)).toBe(1)
    expect(pace.waits).toBe(false)
    expect(pace.next(20, true)).toBeCloseTo(0.7)
  })
  it('a very slow computer gets there quickly, but never below a third', () => {
    const pace = new Pace()
    expect(run(pace, 9, 200)).toBe(0.5)
    expect(run(pace, 9, 120)).toBe(0.35)
    expect(run(pace, 90, 70)).toBe(0.35)
  })
  it('give the sharp picture back if fewer pixels do not help', () => {
    const pace = new Pace()
    run(pace, 9, 40)
    expect(run(pace, 9, 39)).toBe(1)
    expect(run(pace, 90, 39)).toBe(1)
  })
})

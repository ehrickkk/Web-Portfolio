import { describe, expect, it } from 'vitest'
import { site } from '../../src/content'
import { ARRIVED, CROSSED, CUES, LENGTH, rateAt, STAYS } from '../../src/sections/about/times'

const cues = [CUES.start, CUES.study, ...Object.values(CUES.words), ...CUES.lines]

describe('the film of About', () => {
  it('shows everything before it ends', () => {
    for (const [from, to] of cues) {
      expect(from).toBeGreaterThanOrEqual(0)
      expect(to).toBeGreaterThan(from)
      expect(to).toBeLessThanOrEqual(LENGTH)
    }
  })
  it('has a moment for every word of the content', () => {
    expect(site.about.steps.map((s) => s.word)).toEqual(Object.keys(CUES.words))
  })
  it('crosses his arms before the first line and the first word', () => {
    for (const [from] of [...CUES.lines, ...Object.values(CUES.words)]) expect(from).toBeGreaterThan(CROSSED)
  })
})

describe('the speed of the film', () => {
  it('is normal as long as the visitor stands still', () => {
    expect(rateAt(0)).toBe(1)
    expect(rateAt(ARRIVED)).toBe(1)
    expect(rateAt(-3)).toBe(1)
  })
  it('only grows on the way, up to 2.8 times', () => {
    let last = 1
    for (let way = 0; way <= STAYS; way += 0.01) {
      expect(rateAt(way)).toBeGreaterThanOrEqual(last)
      last = rateAt(way)
    }
    expect(rateAt(STAYS / 2)).toBeCloseTo(2.8)
    expect(rateAt(99)).toBeCloseTo(2.8)
  })
})

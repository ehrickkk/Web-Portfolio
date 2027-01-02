import { describe, expect, it } from 'vitest'
import { Matrix4, Vector3 } from 'three'
import { drawMark, markOutlines } from '../../src/scenes/shared/mark.ts'
import { lettersOf, setWord } from '../../src/scenes/hero/letters.ts'
import { planHero } from '../../src/scenes/hero/plan.ts'
import { Rig } from '../../src/scenes/hero/rig.ts'

describe('the plan of the hero', () => {
  const sizes = [[1920, 1080], [1464, 642], [1440, 900], [1024, 768], [844, 390], [390, 844], [360, 640]]

  it.each(sizes)('%i × %i: the card hangs between the words and stays in the window', (w, h) => {
    const p = planHero(w, h, 76, 60)
    const half = p.card.w / 2
    expect(p.top).toBeGreaterThan(0)
    expect(p.card.cy + half * 1.35).toBeLessThan(h)
    if (!p.upright) {
      expect(p.card.cx - half).toBeGreaterThan(p.apart[0])
      expect(p.card.cx + half).toBeLessThan(p.apart[1])
      expect(p.outer[0]).toBeLessThan(0)
      expect(p.outer[1]).toBeGreaterThan(w)
    } else {
      // phones show the complete name
      expect(p.outer[0]).toBeGreaterThanOrEqual(0)
      expect(p.outer[1]).toBeLessThanOrEqual(w)
    }
  })
  it('has no negative sizes in a tiny window with very large text', () => {
    for (const [w, h, foot] of [[320, 480, 320], [320, 380, 240], [300, 334, 500]]) {
      const p = planHero(w, h, 90, foot)
      expect(p.card.w).toBeGreaterThan(0)
      expect(p.cap).toBeGreaterThan(0)
      expect(p.card.hidden).toBe(true)
    }
  })
  it('keeps the name in the middle before the card falls', () => {
    const p = planHero(1440, 900, 76, 60)
    const left = p.together[0] - p.words[0].width
    const right = p.together[1] + p.words[1].width
    expect(left + right).toBeCloseTo(1440, 6)
  })
})

describe('letters and mark', () => {
  it('sets a word in the height that was asked for', () => {
    const word = setWord('ERIC', 200)
    expect(word.width).toBeCloseTo(lettersOf('ERIC').reduce((_, l) => l.x + l.width, 0) * 200, 6)
    expect(word.path).not.toContain('NaN')
  })
  it('draws the EL mark as in logo/EL.svg', () => {
    const points = markOutlines(63).map((p) => p.map(([x, y]) => `${x} ${y + 4}`).join(' '))
    expect(points).toEqual(['0 4 33 4 29 12 0 12', '0 17 26 17 22 25 0 25', '0 30 19 30 15 38 0 38', '38 4 48 4 35 30 63 30 59 38 21 38'])
    expect(drawMark).toBeTypeOf('function')
  })
})

describe('the physics of the card', () => {
  const hanging = () => ({ w: 288, h: 389, arm: 240, strap: 300, z: 36, anchor: new Vector3(0, 480, 36) })
  const run = (rig: Rig, seconds: number, each?: () => void) => {
    for (let i = 0; i < seconds * 60; i++) {
      rig.step(1 / 60)
      each?.()
    }
  }

  it('comes to rest after the fall, with the right side in front', () => {
    const rig = new Rig(hanging())
    rig.side = 1
    rig.dropFrom(40, 100)
    rig.right.set(-1, 0, 0)
    run(rig, 0.6)
    rig.flip(1)
    run(rig, 14)
    expect(rig.still).toBe(true)
    expect(rig.side).toBe(0)
    expect(rig.centre.x).toBeCloseTo(0, 3)
    expect(rig.right.x).toBe(1)
  })
  it('falls the same way at 60 and at 120 pictures per second', () => {
    const fall = (rate: number) => {
      const rig = new Rig(hanging())
      rig.dropFrom(40, 100)
      for (let i = 0; i < rate; i++) rig.step(1 / rate)
      return rig.centre.clone()
    }
    expect(fall(60).distanceTo(fall(120))).toBeLessThan(12)
  })
  it('survives the wildest throw and never leaves the strap', () => {
    const rig = new Rig(hanging())
    rig.throwLimit = 1500
    rig.grab(100, 400)
    for (let i = 0; i < 40; i++) {
      rig.move(i % 2 ? 2000 : -2000, i % 3 ? 900 : -900, 76)
      rig.step(1 / 30)
    }
    rig.release()
    run(rig, 20, () => {
      expect(Number.isFinite(rig.centre.x)).toBe(true)
      expect(rig.centre.distanceTo(rig.anchor)).toBeLessThan(300 + 240 + 80)
    })
    expect(rig.still).toBe(true)
    expect(rig.basis(new Matrix4()).determinant()).toBeCloseTo(1, 5)
  })
})

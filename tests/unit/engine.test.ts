import { describe, expect, it } from 'vitest'
import { period } from '../../src/content/period.ts'
import { entryId, partOf, readPlaces, writePlaces } from '../../src/engine/places.ts'
import { placeIn } from '../../src/engine/scroll.ts'
import { headHtml, headOf } from '../../src/head.ts'

const box = (start: Record<string, string> = {}) => {
  const data = new Map(Object.entries(start))
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  } as unknown as Storage
}

describe('the place in a section', () => {
  it('goes from 0 to 1 and stays there', () => {
    expect([500, 0, -350, -700, -2000].map((top) => placeIn(top, 1500, 800))).toEqual([0, 0, 0.5, 1, 1])
  })
  it('is 0 or 1 if the section is not taller than the window', () => {
    expect([placeIn(10, 800, 800), placeIn(0, 800, 800), placeIn(-5, 400, 800)]).toEqual([0, 1, 1])
  })
})

describe('remembered places', () => {
  it('come back after saving', () => {
    const storage = box()
    const places = new Map([['a', { path: '/projects', y: 120, load: 'x' }]])
    writePlaces(() => storage, places)
    expect(readPlaces(() => storage)).toEqual(places)
  })
  it('ignore anything broken', () => {
    for (const bad of ['{', '[]', 'null', '{"a":{"path":"/","y":null,"load":"x"}}', '{"a":5}'])
      expect(readPlaces(() => box({ 'press-places': bad })).size).toBe(0)
  })
  it('work without storage', () => {
    const none = () => {
      throw new Error('switched off')
    }
    expect(readPlaces(none).size).toBe(0)
    expect(() => writePlaces(none, new Map())).not.toThrow()
  })
  it('keep two first pages apart', () => {
    expect(entryId('default', '/')).not.toBe(entryId('default', '/projects'))
    expect(entryId('k1', '/')).toBe('k1')
  })
  it('a broken #part does not stop the page', () => {
    expect(partOf('#%E0%A4%A')).toBe('%E0%A4%A')
    expect(partOf('#r%C3%A9sum%C3%A9')).toBe('résumé')
  })
})

describe('dates', () => {
  it.each([
    [{ from: '2025', to: '2026' }, '2025 to 2026'],
    [{ from: '2026-07', to: '2026-10' }, 'Jul 2026 to Oct 2026'],
    [{ from: '2026-11', to: '2026-11' }, 'Nov 2026'],
    [{ from: '2026-01' }, 'Jan 2026 to now'],
  ])('%o', (entry, words) => expect(period(entry)).toBe(words))
})

describe('the head of a page', () => {
  it('has the chosen titles', () => {
    expect(headOf('/').title).toBe('Eric Lor | Software that fits')
    expect(headOf('/projects').title).toBe('All projects | Eric Lor')
    expect(headOf('/projects/seated').title).toBe('Seated | Eric Lor')
  })
  it('has one address, with or without / at the end', () => {
    expect(headOf('/projects/').url).toBe('https://ericlor.vercel.app/projects')
    expect(headOf('/').url).toBe('https://ericlor.vercel.app/')
  })
  it('names the link picture with the full address', () => {
    expect(headHtml('/projects/animo')).toContain('content="https://ericlor.vercel.app/share.jpg"')
  })
})

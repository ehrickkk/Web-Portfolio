import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ContentError, readContent } from '../../scripts/read-content.ts'
import { address, colour } from '../../src/content/schema.ts'

let dir = ''
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'press-content-'))
  cpSync('content', dir, { recursive: true })
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

// The content is changed on purpose in strange ways, so it has no fixed shape here.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any
function change(file: string, edit: (data: Loose) => void) {
  const path = join(dir, file)
  const data: Loose = JSON.parse(readFileSync(path, 'utf8'))
  edit(data)
  writeFileSync(path, JSON.stringify(data))
}
function problems(): string[] {
  try {
    readContent(dir)
    return []
  } catch (e) {
    if (e instanceof ContentError) return e.problems
    throw e
  }
}

describe('the real content', () => {
  it('has no mistake', () => expect(problems()).toEqual([]))

  it('contains no phone number', () => {
    const all = ['site', 'projects', 'roles', 'awards', 'skills'].map((f) => readFileSync(`content/${f}.json`, 'utf8'))
    expect(all.join('\n')).not.toMatch(/(\+?63|\b0)[\s-]?9\d{2}[\s-]?\d{3}[\s-]?\d{4}/)
  })

  it('says the same as the finished 404 page', () => {
    const page = readFileSync('public/404.html', 'utf8')
    const { heading, text, start } = readContent(dir).site.notFound
    for (const words of [heading, text, start]) expect(page).toContain(words)
  })
})

describe('a mistake stops the build and is named', () => {
  it('missing name', () => {
    change('projects.json', (d) => delete d[0].title)
    expect(problems()).toEqual([expect.stringMatching(/^projects\.json: 0\.title: /)])
  })
  it('text that is too long', () => {
    change('projects.json', (d) => (d[0].title = 'x'.repeat(31)))
    expect(problems()[0]).toContain('must not be longer than 30 characters')
  })
  it('HTML in a text', () => {
    change('roles.json', (d) => (d[0].text = 'Hello <img src=x onerror=alert(1)>'))
    expect(problems()[0]).toContain('without HTML')
  })
  it('unsafe link', () => {
    change('projects.json', (d) => (d[0].links.live = 'javascript:alert(1)'))
    expect(problems()[0]).toContain('must start with https://')
  })
  it('a field that nobody knows', () => {
    change('site.json', (d) => (d.phone = '123'))
    expect(problems()).toHaveLength(1)
  })
  it('wrong date, and an end before the start', () => {
    change('roles.json', (d) => {
      d[0].from = '2026-13'
      d[1].to = '2024'
    })
    expect(problems()).toHaveLength(2)
  })
  it('broken file', () => {
    writeFileSync(join(dir, 'awards.json'), '[{')
    expect(problems()[0]).toContain('awards.json: cannot be read')
  })
  it('the same id, the same place in the scroll', () => {
    change('projects.json', (d) => {
      d[1].id = d[0].id
      d[1].scroll.place = d[0].scroll.place
    })
    expect(problems()).toHaveLength(2)
  })
  it('a key with an unknown project, symbol and skill', () => {
    change('skills.json', (d) => Object.assign(d.keys[0], { project: 'Nothing', symbol: 'nothing', name: 'Nothing' }))
    expect(problems()).toHaveLength(3)
  })
})

describe('the real build', () => {
  it('stops and names the file and the field', () => {
    change('projects.json', (d) => (d[0].links.live = 'javascript:alert(1)'))
    const { status, stdout, stderr } = spawnSync(
      process.execPath,
      ['node_modules/vite/bin/vite.js', 'build', '--outDir', join(dir, 'out')],
      { env: { ...process.env, CONTENT_DIR: dir }, encoding: 'utf8' },
    )
    expect(status).not.toBe(0)
    expect(stdout + stderr).toContain('projects.json: 0.links.live: must start with https://')
  }, 30_000)
})

describe('what is allowed', () => {
  it('a project that only has an id and a name', () => {
    change('projects.json', (d) => d.push({ id: 'new', title: 'New' }))
    expect(problems()).toEqual([])
  })
  it('an entry without an end, no awards at all, an empty keypad', () => {
    change('roles.json', (d) => delete d[0].to)
    change('awards.json', (d) => d.splice(0))
    change('skills.json', (d) => d.keys.splice(0))
    expect(problems()).toEqual([])
  })
  it.each(['https://a.b/c', '/Ericlor_CV.pdf', '/#projects', '#top', '/'])('address %s', (s) =>
    expect(address.safeParse(s).success).toBe(true),
  )
  it.each(['http://a.b', '//evil.com', '/\\evil.com', 'javascript:alert(1)', 'mailto:a@b.c', 'a', '', '/a b'])(
    'not the address "%s"',
    (s) => expect(address.safeParse(s).success).toBe(false),
  )
  it('colours and gradients, but no other CSS', () => {
    for (const s of ['#8f1414', 'linear-gradient(#24152c, #0c0c0c 31.5%)']) expect(colour.safeParse(s).success).toBe(true)
    for (const s of ['red', 'url(https://x.y/z)', 'linear-gradient(url(x), #fff)', '#fff;position:fixed'])
      expect(colour.safeParse(s).success).toBe(false)
  })
})

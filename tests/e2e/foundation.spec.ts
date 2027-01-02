import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

interface Words {
  title: string
  id: string
}
const json = <T>(name: string) => JSON.parse(readFileSync(`content/${name}.json`, 'utf8')) as T
const projects = json<Words[]>('projects')
const PAGES = ['/', '/projects', ...projects.map((p) => `/projects/${p.id}`)]

/** Everything the browser complains about, also what the security header would block. */
async function watch(page: Page): Promise<string[]> {
  const bad: string[] = []
  page.on('pageerror', (e) => bad.push(`error: ${e.message}`))
  page.on('console', (m) => {
    // Safari only notes that the header is in report mode without a place to report to. That is on purpose until step 9.
    if (m.type() === 'error' && !/report-only mode|report-uri/.test(m.text())) bad.push(`console: ${m.text()}`)
  })
  page.on('response', (r) => {
    if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`)
  })
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) =>
      console.error(`security header: ${e.violatedDirective} ${e.blockedURI}`),
    )
  })
  return bad
}

/** All words of the content, without addresses and settings. */
function wordsOf(value: unknown, key = ''): string[] {
  const skip = ['url', 'to', 'from', 'id', 'symbol', 'color', 'resume', 'links', 'pictures', 'card', 'label', 'inIndex']
  if (skip.includes(key)) return []
  if (typeof value === 'string') return [value]
  if (Array.isArray(value)) return value.flatMap((v) => wordsOf(v, key))
  if (value && typeof value === 'object') return Object.entries(value).flatMap(([k, v]) => wordsOf(v, k))
  return []
}

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('the start page has the words of every section', async ({ page }) => {
    await page.goto('/')
    const text = ((await page.locator('#root').textContent()) ?? '').replace(/\s+/g, ' ')
    const site = json<Record<string, unknown>>('site')
    const about = { ...(site.about as object), studyShort: '', photo: '', steps: (site.about as { steps: { text: string }[] }).steps.map((s) => s.text) }
    const scroll = json<{ title: string; line: string; meta: string; steps: unknown; scroll?: unknown }[]>('projects').filter((p) => p.scroll)
    const hero = site.hero as { line: string; small: string }
    expect(scroll).toHaveLength(3)
    const wanted = [
      ...wordsOf({ about, experience: site.experience, contact: site.contact }),
      ...scroll.flatMap((p) => wordsOf([p.title, p.line, p.meta, p.steps])),
      hero.line, hero.small, site.role, site.name, site.openTo, site.reply, site.email,
      ...wordsOf(json('roles')), ...wordsOf(json('awards')),
      ...wordsOf((json('skills') as { index: unknown }).index),
      ...(json('skills') as { keys: { line: string }[] }).keys.map((k) => k.line),
    ].filter(Boolean) as string[]
    expect(wanted.filter((w) => !text.includes(w.replace(/\s+/g, ' ')))).toEqual([])
  })

  test('every project page has its complete text', async ({ page }) => {
    for (const p of json<(Words & { text: string[]; contribution: string[]; stack: string[] })[]>('projects')) {
      await page.goto(`/projects/${p.id}`)
      await expect(page.locator('h1')).toHaveText(p.title)
      const text = (await page.locator('main').textContent()) ?? ''
      for (const t of [...p.text, ...p.contribution, ...p.stack]) expect(text).toContain(t)
    }
  })
})

for (const address of PAGES)
  test(`${address} loads without a complaint and is accessible`, async ({ page }) => {
    const bad = await watch(page)
    await page.goto(address)
    await expect(page.locator('h1')).toHaveCount(1)
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([])
    expect(bad).toEqual([])
  })

test('every page has its own title, description and link picture in the finished file', async ({ request }) => {
  const titles = new Set<string>()
  const descriptions = new Set<string>()
  for (const address of PAGES) {
    const html = await (await request.get(address)).text()
    titles.add(html.match(/<title>(.+?)<\/title>/)?.[1] ?? '')
    descriptions.add(html.match(/<meta name="description" content="(.+?)"/)?.[1] ?? '')
    expect(html).toContain('og:image" content="https://ericlor.vercel.app/share.jpg"')
    expect(html).not.toMatch(/<!--(head|body)-->/)
  }
  expect(titles.size).toBe(PAGES.length)
  expect(descriptions.size).toBe(PAGES.length)
  expect(titles.has('') || descriptions.has('')).toBe(false)
})

test('a wrong address shows the new page and answers 404', async ({ page }) => {
  for (const wrong of ['/nothing', '/projects/nothing', '/projects/seated/more']) {
    const answer = await page.goto(wrong)
    expect(answer?.status()).toBe(404)
    await expect(page.locator('h1')).toHaveText('This page doesn’t fit.')
  }
  await page.getByRole('link', { name: 'Go to the start page' }).click()
  await expect(page).toHaveTitle('Eric Lor | Software that fits')
})

test('there is only one address for every page', async ({ request }) => {
  const pairs = [['/projects/', '/projects'], ['/index.html', '/'], ['/projects/index.html', '/projects'], ['/projects/seated/index.html', '/projects/seated']]
  for (const [long, short] of pairs) {
    const answer = await request.get(long, { maxRedirects: 0 })
    expect(answer.status(), long).toBe(308)
    expect(answer.headers().location, long).toBe(short)
  }
})

test('the security headers are there', async ({ request }) => {
  const headers = (await request.get('/')).headers()
  expect(headers['x-content-type-options']).toBe('nosniff')
  expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin')
  expect(headers['content-security-policy-report-only']).toContain("script-src 'self';")
})

test('icons, CV, link picture and manifest exist', async ({ request }) => {
  for (const file of ['/favicon.ico', '/favicon.svg', '/apple-touch-icon.png', '/icon-192.png', '/icon-512.png', '/site.webmanifest', '/share.jpg', '/Ericlor_CV.pdf'])
    expect((await request.get(file)).status(), file).toBe(200)
})

test('links change the page, and Back returns to the same place', async ({ page }) => {
  const bad = await watch(page)
  await page.goto('/')
  await page.getByRole('link', { name: 'View all projects' }).scrollIntoViewIfNeeded()
  const before = await page.evaluate(() => scrollY)
  expect(before).toBeGreaterThan(300)
  await page.waitForTimeout(250)
  await page.getByRole('link', { name: 'View all projects' }).click()
  await expect(page).toHaveTitle('All projects | Eric Lor')
  expect(await page.evaluate(() => scrollY)).toBe(0)
  await page.getByRole('link', { name: 'Seated' }).click()
  await expect(page).toHaveTitle('Seated | Eric Lor')
  await page.goBack()
  await page.goBack()
  await expect(page).toHaveTitle('Eric Lor | Software that fits')
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(before)
  await page.goForward()
  await expect(page).toHaveTitle('All projects | Eric Lor')
  expect(bad).toEqual([])
})

test('the menu goes to a section, also from another page', async ({ page }) => {
  await page.goto('/projects/kept')
  await page.getByRole('navigation').getByRole('link', { name: 'Contact' }).click()
  await expect(page).toHaveURL('/#contact')
  await expect(page.locator('#contact')).toBeInViewport()
  await page.goto('/#%E0%A4%A')
  await expect(page.locator('h1')).toBeVisible()
})

test('someone who scrolls after a Reload, before the scripts are there, is not pulled back', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => scrollTo(0, 1500))
  await page.waitForTimeout(400)
  let go = () => {}
  const wait = new Promise<void>((done) => (go = done))
  await page.route('**/assets/*.js', async (route) => {
    await wait
    await route.continue()
  })
  await page.reload({ waitUntil: 'commit' })
  await page.locator('#contact').waitFor()
  await page.waitForTimeout(300)
  await page.mouse.move(400, 300)
  await page.mouse.wheel(0, 400)
  await page.waitForTimeout(500)
  const there = await page.evaluate(() => scrollY)
  expect(there).toBeGreaterThan(200)
  expect(there).toBeLessThan(1400)
  go()
  await page.waitForLoadState('load')
  await page.waitForTimeout(500)
  expect(await page.evaluate(() => scrollY)).toBe(there)
})

for (const address of ['/', '/#contact'])
  test(`Reload keeps the place at ${address}`, async ({ page }) => {
    await page.goto(address)
    await page.waitForTimeout(200)
    await page.evaluate(() => scrollTo(0, 700))
    await page.waitForTimeout(400)
    await page.reload()
    await page.waitForTimeout(400)
    expect(await page.evaluate(() => scrollY)).toBe(700)
  })

test('the keyboard goes along with the menu, and with a new page', async ({ page, browserName }) => {
  await page.goto('/')
  await page.getByRole('navigation').getByRole('link', { name: 'Contact' }).press('Enter')
  await expect(page.locator('#contact')).toBeFocused()
  if (browserName !== 'webkit') {
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: 'eric.develos.lor@gmail.com' })).toBeFocused()
  }
  await page.getByRole('link', { name: 'View all projects' }).press('Enter')
  await expect(page.getByRole('heading', { name: 'All projects' })).toBeFocused()
})

test('the classes of Tailwind are stronger than the basic styles', async ({ page }) => {
  await page.goto('/')
  const order = await page.evaluate(() => {
    const names: string[] = []
    for (const sheet of document.styleSheets)
      for (const rule of sheet.cssRules) {
        if (rule instanceof CSSLayerStatementRule) names.push(...rule.nameList)
        if (rule instanceof CSSLayerBlockRule) names.push(rule.name)
      }
    return [...new Set(names)].filter((n) => ['theme', 'base', 'utilities'].includes(n))
  })
  expect(order.indexOf('base')).toBeGreaterThanOrEqual(0)
  if (order.includes('utilities')) expect(order.indexOf('utilities')).toBeGreaterThan(order.indexOf('base'))
})

for (const [width, height] of [[1920, 1080], [1464, 642], [1440, 900], [1024, 768], [390, 844], [360, 640], [320, 568]])
  test(`nothing runs out of the window at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    for (const address of ['/', '/projects', '/projects/seated', '/nothing']) {
      await page.goto(address)
      // Pictures may be larger than their stage, which cuts them. Words may not.
      const over = await page.evaluate(() =>
        [...document.querySelectorAll('body *')]
          .filter((e) => !['IMG', 'VIDEO', 'CANVAS'].includes(e.tagName) && !e.closest('svg') && e.textContent?.trim())
          .filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1)
          .map((e) => e.outerHTML.slice(0, 80)),
      )
      expect(over, address).toEqual([])
      // also the text itself, not only its box
      expect(await page.evaluate(() => document.body.scrollWidth <= document.documentElement.clientWidth), address).toBe(true)
    }
  })

for (const width of [1280, 390])
  test(`text at 200 per cent stays readable, ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    for (const address of ['/', '/projects/seated']) {
      await page.goto(address)
      await page.addStyleTag({ content: 'html{font-size:200%}' })
      expect(await page.evaluate(() => document.body.scrollWidth <= document.documentElement.clientWidth), address).toBe(true)
    }
  })

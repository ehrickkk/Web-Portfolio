import { expect, test, type Page } from '@playwright/test'

/**
 * The hero. Most checks ask for reduced motion: then everything stands in its place at once, and the answers do not
 * depend on the speed of the test computer. Firefox and Safari are tested with whatever graphics they have here.
 */
const SIZES = [[1920, 1080], [1464, 642], [1440, 900], [1024, 768], [844, 390], [390, 844], [360, 640], [320, 568]] as const

const scene = (page: Page) => page.locator('[data-scene]')
const card = (page: Page) => page.locator('#card')
const turnButton = (page: Page) => page.locator('#how button')

function watch(page: Page) {
  const bad: string[] = []
  page.on('pageerror', (e) => bad.push(e.message))
  page.on('response', (r) => void (r.status() >= 400 && bad.push(`${r.status()} ${r.url()}`)))
  page.on('console', (m) => {
    if (m.type() === 'error' && !/report-only mode|report-uri/.test(m.text())) bad.push(m.text())
  })
  return bad
}
async function open(page: Page, address = '/') {
  await page.goto(address)
  await expect(scene(page)).not.toHaveAttribute('data-scene', 'waiting', { timeout: 45_000 })
  return (await scene(page).getAttribute('data-scene')) as '3d' | 'standing'
}
const no3D = (page: Page) =>
  page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext as (...a: unknown[]) => unknown
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return kind.startsWith('webgl') ? null : original.call(this, kind, ...rest)
    } as typeof HTMLCanvasElement.prototype.getContext
  })
const middleOf = async (page: Page) => {
  const box = await card(page).boundingBox()
  if (!box) throw new Error('The card has no place')
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, ...{ w: box.width, h: box.height } }
}
/** scrolls the camera: 0 is the hero, 1 is About */
const camera = (page: Page, place: number) =>
  page.evaluate((p) => {
    const section = document.getElementById('top')!
    window.scrollTo(0, (section.offsetHeight - (section.firstElementChild as HTMLElement).offsetHeight) * p)
  }, place)
/** pictures drawn in this time */
async function drawnIn(page: Page, ms: number) {
  const read = () => page.locator('#speed').getAttribute('data-drawn').then(Number)
  await page.waitForTimeout(600)
  const before = await read()
  await page.waitForTimeout(ms)
  return (await read()) - before
}

test.describe('standing still (reduced motion)', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })

  for (const [width, height] of SIZES)
    test(`${width} × ${height}: nothing is cut and nothing covers the words`, async ({ page }) => {
      const bad = watch(page)
      await page.setViewportSize({ width, height })
      const kind = await open(page)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      const boxes = await page.evaluate(() => {
        const box = (e: Element | null) => {
          const r = e?.getBoundingClientRect()
          return r && r.width ? [r.left, r.top, r.right, r.bottom] : null
        }
        const stage = document.querySelector('[data-scene]')!
        const texts = [...stage.querySelectorAll('#how, #how ~ *, p:not(#how)')].map((e) => {
          const range = document.createRange()
          range.selectNodeContents(e)
          return box(range as unknown as Element)
        })
        return { texts: texts.filter((t) => t !== null), menu: box(stage.querySelector('header')), card: box(stage.querySelector('#card')) }
      })
      expect(boxes.texts.length).toBeGreaterThanOrEqual(2)
      for (const [left, top, right, bottom] of boxes.texts) {
        expect(left).toBeGreaterThanOrEqual(0)
        expect(right).toBeLessThanOrEqual(width)
        expect(bottom).toBeLessThanOrEqual(Math.max(height, 300))
        if (kind === '3d' && boxes.card) {
          const [l, t, r, b] = boxes.card
          const over = Math.min(right, r) - Math.max(left, l) > 1 && Math.min(bottom, b) - Math.max(top, t) > 1
          expect(over, 'the card covers a text').toBe(false)
        }
      }
      expect(bad).toEqual([])
    })

  test('the card turns with the button, a tap, and the keyboard', async ({ page }) => {
    test.skip((await open(page)) !== '3d', 'no 3D in this browser here')
    const words = turnButton(page)
    await expect(words).toHaveText('turn the card')
    await words.click()
    await expect(words).toHaveText('turn it back')
    await words.click()
    await expect(words).toHaveText('turn the card')
    const { x, y } = await middleOf(page)
    await page.mouse.click(x, y)
    await expect(words).toHaveText('turn it back')
    await card(page).focus()
    await page.keyboard.press('Enter')
    await expect(words).toHaveText('turn the card')
  })

  test('the keyboard goes from the menu to the card to the words, and the focus is visible', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'Safari skips links with Tab unless the visitor switches it on')
    const kind = await open(page)
    const seen: string[] = []
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab')
      seen.push(
        await page.evaluate(() => {
          const e = document.activeElement as HTMLElement
          const outline = getComputedStyle(e)
          const shown = outline.outlineStyle !== 'none' && parseFloat(outline.outlineWidth) >= 2
          return `${(e.getAttribute('aria-label') ?? e.textContent ?? '').slice(0, 15)}${shown ? '' : ' (no focus ring)'}`
        }),
      )
    }
    const menu = ['Eric Lor, start', 'Projects', 'Résumé', 'Contact']
    expect(seen.slice(0, 4)).toEqual(menu)
    if (kind === '3d') expect(seen.slice(4)).toEqual(['ID card. Press ', 'turn the card'])
  })

  test('another window size moves everything to its new place', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    test.skip((await open(page)) !== '3d', 'no 3D in this browser here')
    await turnButton(page).click()
    await page.setViewportSize({ width: 390, height: 844 })
    await expect.poll(async () => Math.round((await middleOf(page)).w), { timeout: 15_000 }).toBeGreaterThan(200)
    const { x, w } = await middleOf(page)
    expect(x - w / 2).toBeGreaterThan(0)
    expect(x + w / 2).toBeLessThan(390)
    await expect(turnButton(page), 'the side stays').toHaveText('turn it back')
  })

  test('the camera trial: the hero goes, the photo of About comes, and back', async ({ page }) => {
    const bad = watch(page)
    await open(page)
    const words = page.getByText('Software should fit like a good suit.')
    await camera(page, 1)
    await expect(words).toBeHidden()
    await expect(card(page)).toBeHidden()
    const photo = page.locator('[data-scene] img[src*="about-first"]')
    await expect(photo).toBeVisible()
    const box = await photo.boundingBox()
    const { width, height } = page.viewportSize()!
    expect(box!.height).toBeGreaterThan(height * 0.6)
    expect(box!.x).toBeGreaterThan(-width * 0.1)
    await camera(page, 0)
    await expect(words).toBeVisible()
    expect(bad).toEqual([])
  })

  test('very large text stays readable', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => (document.documentElement.style.fontSize = '200%')))
    await open(page)
    const box = await page.getByText('Software should fit like a good suit.').boundingBox()
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.y + box!.height).toBeLessThanOrEqual(720)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  })

  test('standing still, nothing is drawn', async ({ page }) => {
    await open(page, '/?speed')
    await page.mouse.move(5, 5)
    await expect.poll(() => drawnIn(page, 700), { timeout: 40_000 }).toBe(0)
  })
})

test.describe('without 3D', () => {
  test('the standing picture is complete, and the camera works', async ({ page }) => {
    const bad = watch(page)
    await no3D(page)
    expect(await open(page)).toBe('standing')
    await expect(page.locator('[data-scene] canvas')).toHaveCount(0)
    await expect(page.locator('[data-scene] svg path[d^="M"]')).toHaveCount(5) // EL mark, two words, and their two copies
    await expect(card(page)).toBeHidden()
    await expect(page.locator('#how')).toBeHidden()
    await expect(page.getByText('Software should fit like a good suit.')).toBeVisible()
    await camera(page, 0.5)
    await camera(page, 1)
    await expect(page.getByText('Software should fit like a good suit.')).toBeHidden()
    await camera(page, 0)
    await expect(page.getByText('Software should fit like a good suit.')).toBeVisible()
    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForTimeout(300)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    expect(bad).toEqual([])
  })

  test('without JavaScript the name, both lines and the menu can be read', async ({ browser }) => {
    const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage()
    await page.goto('http://localhost:4173/')
    const name = await page.locator('h1').boundingBox()
    expect(name!.width).toBeGreaterThan(400)
    for (const text of ['Software should fit like a good suit.', 'Web and mobile apps, shaped around the people who use them.'])
      await expect(page.getByText(text)).toBeVisible()
    await expect(page.getByRole('link', { name: 'Résumé' }).first()).toBeVisible()
    await expect(card(page)).toBeHidden()
    await page.context().close()
  })
})

test.describe('if something goes wrong', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })

  test('lost graphics: first the standing picture, then one new try, then the standing picture for good', async ({ page }) => {
    test.skip((await open(page)) !== '3d', 'no 3D in this browser here')
    const lose = () =>
      page.evaluate(() => {
        const canvas = document.querySelector('[data-scene] canvas') as HTMLCanvasElement
        canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext()
      })
    await lose()
    await expect(scene(page)).not.toHaveAttribute('data-scene', '3d')
    await expect(page.getByText('Software should fit like a good suit.')).toBeVisible()
    await expect(scene(page)).toHaveAttribute('data-scene', '3d', { timeout: 45_000 })
    await expect(page.locator('[data-scene] canvas')).toHaveCount(3)
    await lose()
    await expect(scene(page)).toHaveAttribute('data-scene', 'standing', { timeout: 20_000 })
    await page.waitForTimeout(2500)
    await expect(scene(page)).toHaveAttribute('data-scene', 'standing')
  })

  test('the 3D code cannot be loaded: the standing picture takes its place', async ({ page }) => {
    await page.route('**/assets/three-*.js', (route) => route.abort())
    await page.goto('/')
    await expect(scene(page)).toHaveAttribute('data-scene', 'standing', { timeout: 20_000 })
    await expect(page.getByText('Software should fit like a good suit.')).toBeVisible()
  })

  test('going to another page and back leaves no old graphics behind', async ({ page }) => {
    const bad = watch(page)
    await open(page)
    for (let i = 0; i < 3; i++) {
      await page.evaluate(() => document.querySelector<HTMLAnchorElement>('a[href="/projects"]')!.click())
      await expect(page).toHaveURL('/projects')
      await page.goBack()
      await expect(scene(page)).not.toHaveAttribute('data-scene', 'waiting', { timeout: 45_000 })
    }
    expect(await page.locator('[data-scene] canvas').count()).toBeLessThanOrEqual(3)
    expect(bad).toEqual([])
  })
})

test.describe('with movement', () => {
  test.describe.configure({ timeout: 240_000 })
  // Small, because these tests draw every picture without a graphics card.
  test.use({ viewport: { width: 640, height: 400 } })

  test('the card falls, rests, can be dragged and thrown, and then nothing is drawn', async ({ page }) => {
    const bad = watch(page)
    test.skip((await open(page, '/?speed')) !== '3d', 'no 3D in this browser here')
    const rest = () => expect.poll(() => drawnIn(page, 1500), { timeout: 150_000 }).toBe(0)
    await rest()
    const home = await middleOf(page)
    expect(Math.abs(home.x - 320)).toBeLessThan(60)
    await expect(turnButton(page)).toHaveText('turn the card')

    await page.mouse.move(home.x, home.y)
    await page.mouse.down()
    await page.mouse.move(home.x + 60, home.y, { steps: 4 })
    await page.mouse.move(home.x + 130, home.y - 20, { steps: 4 })
    await expect.poll(async () => (await middleOf(page)).x - home.x, { timeout: 30_000 }).toBeGreaterThan(50)
    await expect(turnButton(page), 'dragging does not turn it').toHaveText('turn the card')
    await page.mouse.move(home.x - 200, home.y + 60, { steps: 2 })
    await page.mouse.up()
    for (let i = 0; i < 6; i++) {
      const { x, y } = await middleOf(page)
      expect(x).toBeGreaterThan(-60)
      expect(x).toBeLessThan(700)
      expect(y).toBeGreaterThan(-200)
      expect(y).toBeLessThan(500)
      await page.waitForTimeout(150)
    }
    await page.mouse.move(2, 2)
    await rest()
    const back = await middleOf(page)
    expect(Math.hypot(back.x - home.x, back.y - home.y)).toBeLessThan(2)
    expect(bad).toEqual([])
  })

  test('scrolled away or in another tab, nothing is drawn', async ({ page }) => {
    test.skip((await open(page, '/?speed')) !== '3d', 'no 3D in this browser here')
    await page.evaluate(() => document.getElementById('contact')!.scrollIntoView())
    await expect.poll(() => drawnIn(page, 600), { timeout: 20_000 }).toBe(0)
    await page.evaluate(() => window.scrollTo(0, 0))
    await expect.poll(() => drawnIn(page, 600), { timeout: 20_000 }).toBeGreaterThan(0)
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await expect.poll(() => drawnIn(page, 600), { timeout: 20_000 }).toBe(0)
  })
})

test('a finger on the card can still scroll the page', async ({ page }) => {
  await open(page)
  expect(await card(page).evaluate((e) => getComputedStyle(e).touchAction)).toBe('pan-y')
})

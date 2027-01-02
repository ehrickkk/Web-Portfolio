import { expect, test, type Browser, type Page } from '@playwright/test'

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
const shown = async (page: Page) => {
  await expect(scene(page)).not.toHaveAttribute('data-scene', 'waiting', { timeout: 45_000 })
  return (await scene(page).getAttribute('data-scene')) as '3d' | 'standing'
}
/** Opens the page. Chrome must always show the 3D, or a broken 3D would only look like a skipped test. */
async function open(page: Page, address = '/') {
  await page.goto(address)
  const kind = await shown(page)
  if (test.info().project.name === 'chromium') expect(kind, 'Chrome shows the 3D').toBe('3d')
  return kind
}
/** The Safari engine sometimes needs its second try. Firefox has no 3D on most test computers. */
async function open3D(page: Page, address = '/') {
  await page.goto(address)
  const name = test.info().project.name
  test.skip(name === 'firefox' && (await shown(page)) !== '3d', 'Firefox has no 3D on this computer')
  if (name === 'webkit') {
    const has3D = await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'))
    test.skip(!has3D, 'the Safari engine has no 3D on this computer')
  }
  await expect(scene(page)).toHaveAttribute('data-scene', '3d', { timeout: 60_000 })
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
/** takes the graphics away, like a browser that runs out of them */
const lose = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.querySelector('[data-scene] canvas') as HTMLCanvasElement
    canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext()
  })
/** how much of two pictures is different, in per cent */
const difference = (page: Page, a: Buffer, b: Buffer) =>
  page.evaluate(async (pictures) => {
    const [x, y] = await Promise.all(
      pictures.map(async (data) => {
        const image = new Image()
        image.src = `data:image/png;base64,${data}`
        await image.decode()
        const { width, height } = image
        const context = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d')!
        context.drawImage(image, 0, 0)
        return context.getImageData(0, 0, width, height).data
      }),
    )
    let n = 0
    for (let i = 0; i < x.length; i += 4) if (Math.abs(x[i] - y[i]) > 16) n++
    return (400 * n) / x.length
  }, [a.toString('base64'), b.toString('base64')])
/** the colour at the lower edge of the window, in the middle */
const lowerEdge = async (page: Page) => {
  const { width, height } = page.viewportSize()!
  const picture = await page.screenshot({ clip: { x: width / 2 - 2, y: height - 4, width: 4, height: 4 } })
  return page.evaluate(async (data) => {
    const image = new Image()
    image.src = `data:image/png;base64,${data}`
    await image.decode()
    const context = document.createElement('canvas').getContext('2d')!
    context.drawImage(image, 0, 0)
    return context.getImageData(1, 1, 1, 1).data[0]
  }, picture.toString('base64'))
}
/** scrolls the camera: 0 is the hero, 1 is About */
const camera = (page: Page, place: number) =>
  page.evaluate((p) => {
    const section = document.getElementById('top')!
    window.scrollTo(0, (section.offsetHeight - (section.firstElementChild as HTMLElement).offsetHeight) * p)
  }, place)
/** What the speed display says now. It writes twice a second, so wait for a new answer. */
const display = (page: Page) =>
  page.evaluate(async () => {
    const picture = () => new Promise(requestAnimationFrame)
    await new Promise((done) => setTimeout(done, 600))
    await picture()
    await picture()
    const { drawn, asleep } = document.getElementById('speed')!.dataset
    return { drawn: Number(drawn), asleep: asleep === 'true' }
  })
/** pictures drawn in this time */
async function drawnIn(page: Page, ms: number) {
  const before = (await display(page)).drawn
  await page.waitForTimeout(ms)
  return (await display(page)).drawn - before
}
/**
 * The card has fallen and hangs still. Counting pictures is not enough: a computer without a graphics card can need
 * seconds for one picture. And before the fall the loop sleeps too, with the card far above the window.
 */
async function rest(page: Page) {
  await expect
    .poll(async () => (await display(page)).asleep && (await middleOf(page)).y > 0, { timeout: 150_000, intervals: [300] })
    .toBe(true)
  expect(await drawnIn(page, 1000), 'nothing is drawn at rest').toBe(0)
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
    await open3D(page)
    const words = turnButton(page)
    await expect(words).toHaveText('turn the card')
    // Also with reduced motion it turns. It does not jump to the other side.
    const widths = await page.evaluate(async () => {
      const card = document.getElementById('card')!
      const seen = [card.offsetWidth]
      document.querySelector<HTMLElement>('#how button')!.click()
      for (let i = 0; i < 24; i++) {
        await new Promise(requestAnimationFrame)
        seen.push(card.offsetWidth)
      }
      return seen
    })
    expect(Math.min(...widths), 'seen from the side').toBeLessThan(widths[0] * 0.7)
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
    await open3D(page)
    await turnButton(page).click()
    await page.setViewportSize({ width: 390, height: 844 })
    const edges = async () => {
      const { x, w } = await middleOf(page)
      return w > 200 && x - w / 2 > 0 && x + w / 2 < 390
    }
    await expect.poll(edges, { message: 'the whole card is in the new window', timeout: 20_000 }).toBe(true)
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

  for (const [width, height] of [[1280, 720], [390, 844], [320, 700], [320, 568], [320, 380]])
  test(`very large text stays readable at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => (document.documentElement.style.fontSize = '200%')))
    await open(page)
    // the text itself, not its box: the stage cuts what runs out of it
    const cut = await page.evaluate(() => {
      const stage = document.querySelector('[data-scene]')!
      const { bottom } = stage.getBoundingClientRect()
      return [...stage.querySelectorAll('p, button')]
        .filter((e) => e.textContent && getComputedStyle(e).display !== 'none' && !getComputedStyle(e).clipPath.startsWith('inset'))
        .filter((e) => {
          const range = document.createRange()
          range.selectNodeContents(e)
          const r = range.getBoundingClientRect()
          return r.width > 0 && (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > bottom + 1)
        })
        .map((e) => e.textContent)
    })
    expect(cut).toEqual([])
  })

  test('let go, the card glides to its place without swinging, and a finger that scrolls leaves the light alone', async ({ page, browserName }) => {
    test.setTimeout(240_000)
    await page.setViewportSize({ width: 640, height: 400 }) // many pictures, so small ones
    await open3D(page, '/?speed')
    await rest(page)
    const home = await middleOf(page)
    await page.mouse.move(home.x, home.y)
    await page.mouse.down()
    await page.mouse.move(home.x + 90, home.y, { steps: 4 })
    await expect.poll(async () => (await middleOf(page)).x - home.x, { timeout: 30_000 }).toBeGreaterThan(30)
    const way = page.evaluate(async () => {
      const button = document.getElementById('card')!
      const seen: number[] = []
      for (let i = 0; i < 60; i++) {
        await new Promise(requestAnimationFrame)
        const { left, right } = button.getBoundingClientRect()
        seen.push((left + right) / 2)
      }
      return seen
    })
    await page.mouse.up()
    expect(Math.min(...(await way)) - home.x, 'it does not swing to the other side').toBeGreaterThan(-1)
    await rest(page)
    expect(Math.abs((await middleOf(page)).x - home.x)).toBeLessThan(1)

    if (browserName !== 'chromium') return
    await page.addStyleTag({ content: '#speed { display: none !important }' })
    await page.mouse.move(home.x, home.y)
    await page.mouse.down()
    await rest(page)
    const light = await page.screenshot()
    // This is what Chrome sends when it takes the finger for scrolling: the place is 0, 0.
    await card(page).dispatchEvent('pointercancel', { pointerId: 1, clientX: 0, clientY: 0, bubbles: true })
    await rest(page)
    expect(await difference(page, light, await page.screenshot())).toBe(0)
  })

  test('standing still, nothing is drawn', async ({ page }) => {
    const kind = await open(page, '/?speed')
    await page.mouse.move(5, 5)
    if (kind === '3d') await rest(page)
    else expect(await drawnIn(page, 700)).toBe(0)
  })
})

test.describe('without 3D', () => {
  test('the standing picture is complete, and the camera works', async ({ page }) => {
    const bad = watch(page)
    await no3D(page)
    await page.goto('/')
    expect(await shown(page)).toBe('standing')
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

  test('without JavaScript the name, both lines and the menu can be read', async ({ browser, baseURL }) => {
    const page = await (await browser.newContext({ javaScriptEnabled: false, baseURL })).newPage()
    await page.goto('/')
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

  test('lost graphics: first the standing picture, then one new try, then the standing picture for good', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'the Safari engine sometimes needs the one new try for itself')
    await open3D(page)
    await lose(page)
    await expect(scene(page)).not.toHaveAttribute('data-scene', '3d')
    await expect(page.getByText('Software should fit like a good suit.')).toBeVisible()
    await expect(scene(page), 'the new try').toHaveAttribute('data-scene', '3d', { timeout: 45_000 })
    await expect(page.locator('[data-scene] canvas')).toHaveCount(3)
    await turnButton(page).click()
    await expect(turnButton(page), 'the new card can be turned').toHaveText('turn it back')
    await lose(page)
    await expect(scene(page)).toHaveAttribute('data-scene', 'standing', { timeout: 20_000 })
    await page.waitForTimeout(2500)
    await expect(scene(page)).toHaveAttribute('data-scene', 'standing')
  })

  // At the start, in the middle of the camera move, and when the hero is already gone. The last one is a phone.
  for (const [place, width, height] of [[0.3, 1280, 720], [0.7, 1280, 720], [0, 360, 640]])
    test(`a scene that starts again at place ${place}, ${width} × ${height}, looks the same as before`, async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', 'only Chrome draws exactly the same picture twice here')
      await page.setViewportSize({ width, height })
      await open(page)
      await camera(page, place)
      await page.waitForTimeout(1200)
      const before = await page.screenshot()
      await lose(page)
      await expect(scene(page)).not.toHaveAttribute('data-scene', '3d')
      await expect(scene(page)).toHaveAttribute('data-scene', '3d', { timeout: 45_000 })
      await page.waitForTimeout(1200)
      expect((await page.screenshot()).equals(before), 'the same picture').toBe(true)
    })

  test('a new window size looks the same as a fresh start', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'only Chrome draws exactly the same picture twice here')
    await page.setViewportSize({ width: 900, height: 420 })
    await open(page)
    await page.setViewportSize({ width: 400, height: 560 })
    await page.waitForTimeout(2500)
    const resized = await page.screenshot()
    await page.reload()
    await shown(page)
    await page.waitForTimeout(2500)
    expect((await page.screenshot()).equals(resized), 'the same picture').toBe(true)
  })

  test('a new window size at the end of the camera move: his photo stands where it stands after a fresh start', async ({ page }) => {
    const photo = () => page.locator('[data-scene] img[src*="about-first"]').boundingBox()
    for (const [from, to] of [[[390, 844], [844, 390]], [[1280, 900], [1280, 560]]] as const) {
      await page.setViewportSize({ width: to[0], height: to[1] })
      await page.goto('/')
      await shown(page)
      await camera(page, 1)
      await page.waitForTimeout(600)
      const fresh = await photo()
      await page.setViewportSize({ width: from[0], height: from[1] })
      await page.goto('/')
      await shown(page)
      await camera(page, 1)
      await page.setViewportSize({ width: to[0], height: to[1] })
      await expect
        .poll(async () => {
          await camera(page, 1)
          return photo()
        }, { message: `${from} to ${to}`, timeout: 15_000 })
        .toEqual(fresh)
    }
  })

  test('resized further down and back in one jump: the first picture is complete', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'one browser is enough for this')
    await page.setViewportSize({ width: 900, height: 600 })
    await open(page)
    await camera(page, 1)
    await page.setViewportSize({ width: 900, height: 520 })
    await page.waitForTimeout(900)
    // Reads the canvases right after the page has answered the jump, and before the browser shows them.
    const light = await page.evaluate(async () => {
      const answered = new Promise((done) => addEventListener('scroll', () => requestAnimationFrame(done), { once: true }))
      scrollTo(0, 0)
      await answered
      const small = Object.assign(document.createElement('canvas'), { width: 30, height: 20 }).getContext('2d')!
      return [...document.querySelectorAll<HTMLCanvasElement>('[data-scene] canvas')].map((canvas) => {
        small.clearRect(0, 0, 30, 20)
        small.drawImage(canvas, 0, 0, 30, 20)
        return small.getImageData(0, 0, 30, 20).data.reduce((n, v, i) => n + (i % 4 < 3 ? v : 0), 0)
      })
    })
    expect(light).toHaveLength(3)
    for (const sum of light) expect(sum).toBeGreaterThan(1000)
  })

  test('graphics lost while the 3D is still loading: the page stays readable, and the 3D comes with the new try', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'the Safari engine sometimes needs the one new try for itself')
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext as (...a: unknown[]) => unknown
      let first = true
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
        const context = original.call(this, kind, ...rest)
        if (kind === 'webgl2' && context && first) {
          first = false
          setTimeout(() => (context as WebGL2RenderingContext).getExtension('WEBGL_lose_context')!.loseContext(), 20)
        }
        return context
      } as typeof HTMLCanvasElement.prototype.getContext
    })
    await page.addInitScript(() => {
      const seen: string[] = []
      Object.assign(window, { seen })
      new MutationObserver(() => {
        const now = document.querySelector('[data-scene]')?.getAttribute('data-scene')
        if (now && now !== seen.at(-1)) seen.push(now)
      }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-scene'] })
    })
    await page.goto('/')
    await expect(scene(page)).toHaveAttribute('data-scene', 'standing', { timeout: 45_000 })
    await expect(scene(page)).toHaveAttribute('data-scene', '3d', { timeout: 60_000 })
    expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual(['waiting', 'standing', '3d'])
    await turnButton(page).click()
    await expect(turnButton(page)).toHaveText('turn it back')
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
    await open3D(page, '/?speed')
    await rest(page)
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
    await rest(page)
    const back = await middleOf(page)
    expect(Math.hypot(back.x - home.x, back.y - home.y)).toBeLessThan(2)
    expect(bad).toEqual([])
  })

  // While the card falls, the portrait is in front, and the words below still say "turn the card".
  for (const [what, words] of [['press', 'turn it back'], ['new window size', 'turn the card']] as const)
    test(`a ${what} during the fall leaves the right side in front`, async ({ page }) => {
      await page.addInitScript((press) => {
        const look = () => {
          const stage = document.querySelector<HTMLElement>('[data-scene="3d"]')
          const at = document.getElementById('card')?.getBoundingClientRect()
          if (!stage || !at?.height || at.bottom < 30) return void requestAnimationFrame(look)
          stage.dataset.caught = document.querySelector('#how button')!.textContent!
          if (press) document.querySelector<HTMLElement>('#how button')!.click()
          else stage.style.width = '900px'
        }
        requestAnimationFrame(look)
      }, what === 'press')
      await open3D(page, '/?speed')
      await expect(scene(page)).toHaveAttribute('data-caught', 'turn the card', { timeout: 30_000 })
      await rest(page)
      await expect(turnButton(page)).toHaveText(words)
    })

  test('a scene that starts further down looks right when the visitor scrolls up', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'one browser is enough for this picture')
    await open3D(page, '/?speed')
    await rest(page)
    await page.addStyleTag({ content: '#speed { display: none !important }' })
    const first = await page.screenshot()
    await camera(page, 0.7)
    await lose(page)
    await expect(scene(page)).not.toHaveAttribute('data-scene', '3d')
    await expect(scene(page)).toHaveAttribute('data-scene', '3d', { timeout: 60_000 })
    // Slowly: between two places the drawing falls asleep.
    for (const place of [0.55, 0.4, 0.25, 0.12, 0.08, 0.04, 0]) {
      await camera(page, place)
      await expect.poll(async () => (await display(page)).asleep, { timeout: 60_000 }).toBe(true)
    }
    expect(await difference(page, first, await page.screenshot())).toBeLessThan(0.5)
  })

  // A phone stuttered here: 200 000 triangles for the name and 70 orders for the card, in every picture.
  test('one picture stays light for a phone', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'the same orders in every browser')
    await page.setViewportSize({ width: 360, height: 651 })
    await page.addInitScript(() => {
      const count = { orders: 0, corners: 0 }
      Object.assign(window, { count })
      const all = WebGL2RenderingContext.prototype as unknown as Record<string, (...a: number[]) => void>
      const corners: Record<string, (a: number[]) => number> = {
        drawArrays: (a) => a[2], drawElements: (a) => a[1],
        drawArraysInstanced: (a) => a[2] * a[3], drawElementsInstanced: (a) => a[1] * a[4],
      }
      for (const [name, of] of Object.entries(corners)) {
        const original = all[name]
        all[name] = function (...a) {
          count.orders++
          count.corners += of(a)
          original.apply(this, a)
        }
      }
    })
    await open3D(page, '/?speed')
    await rest(page)
    const { orders, corners } = await page.evaluate(async () => {
      const { count } = window as unknown as { count: { orders: number; corners: number } }
      const drawn = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
      document.getElementById('card')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
      await drawn()
      const before = { ...count }
      await new Promise(requestAnimationFrame)
      return { orders: count.orders - before.orders, corners: count.corners - before.corners }
    })
    expect(orders).toBeGreaterThan(5)
    expect(orders).toBeLessThanOrEqual(30)
    expect(corners).toBeLessThan(160_000)
  })

  test('the speed test finds out by itself what costs how much, and leaves the hero as it was', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'one browser is enough for a tool that goes away again')
    await page.setViewportSize({ width: 360, height: 651 })
    const bad = watch(page)
    await open3D(page, '/?speed=test')
    const table = page.locator('#speed')
    await expect(table).toHaveAttribute('data-done', 'true', { timeout: 200_000 })
    const lines = (await table.textContent())!.split('\n')
    const rows = lines.filter((l) => /^[a-z].*\d\.\d +\d+\.\d +\d+$/.test(l))
    expect(rows).toHaveLength(11)
    const ms = (name: string) => Number(rows.find((l) => l.startsWith(name))!.slice(21, 27))
    expect(ms('nothing drawn')).toBeLessThan(ms('sharp again') + 1)
    expect(await table.evaluate((t) => t.scrollWidth <= t.clientWidth)).toBe(true)
    expect(await page.locator('header').first().evaluate((h) => getComputedStyle(h).mixBlendMode)).toBe('difference')
    expect(bad).toEqual([])
  })

  test('scrolled away or in another tab, nothing is drawn', async ({ page }) => {
    await open3D(page, '/?speed')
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

// Real bars cannot be tested here, so the two heights of a phone are made by hand.
test.describe('the bars of a phone', () => {
  const phone = async (browser: Browser, baseURL: string | undefined, reducedMotion: 'reduce' | 'no-preference') => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 745 }, hasTouch: true, isMobile: browser.browserType().name() === 'chromium', reducedMotion, baseURL,
    })
    return { context, page: await context.newPage() }
  }

  test('go away: no strip of another colour below the hero, and his photo reaches the lower edge', async ({ browser, baseURL, browserName }) => {
    test.skip(browserName === 'firefox', 'Firefox cannot act as a phone here')
    const { context, page } = await phone(browser, baseURL, 'reduce')
    await page.goto('/')
    await shown(page)
    // the laid out height is 82 pixels smaller than the window, as on an iPhone
    await page.addStyleTag({ content: '#top { --h: 663px !important }' })
    await page.waitForTimeout(1500)
    expect(await lowerEdge(page), 'dark like the suit').toBeLessThan(24)
    expect(await page.getByText('turn the card').boundingBox().then((b) => b && b.y + b.height)).toBeLessThan(664)
    await camera(page, 1)
    await page.waitForTimeout(600)
    const photo = await page.locator('[data-scene] img[src*="about-first"]').boundingBox()
    expect(photo!.y + photo!.height).toBeGreaterThanOrEqual(744)
    const corner = await page.screenshot({ clip: { x: 6, y: 735, width: 4, height: 4 } })
    const cream = await page.screenshot({ clip: { x: 6, y: 300, width: 4, height: 4 } })
    expect(corner.equals(cream), 'the page goes down to the lower edge').toBe(true)
    await context.close()
  })

  test('change the height of the window inside another app: nothing in the hero jumps', async ({ browser, baseURL, browserName }) => {
    test.skip(browserName === 'firefox', 'Firefox cannot act as a phone here')
    const { context, page } = await phone(browser, baseURL, 'reduce')
    await page.goto('/')
    await shown(page)
    const hero = () =>
      page.evaluate(() => {
        const frame = document.querySelector('[data-scene] > div') as HTMLElement
        return { frame: frame.offsetHeight, canvases: [...frame.querySelectorAll('canvas')].map((c) => `${c.width} ${c.height} ${c.style.height}`) }
      })
    const before = await hero()
    await camera(page, 0.1)
    await page.setViewportSize({ width: 390, height: 830 })
    await page.waitForTimeout(700)
    expect(await hero(), 'while scrolled').toEqual(before)
    await page.setViewportSize({ width: 390, height: 745 })
    await camera(page, 0)
    await page.waitForTimeout(700)
    expect(await hero(), 'the bars are back').toEqual(before)
    await camera(page, 0.1)
    await page.setViewportSize({ width: 390, height: 830 })
    await camera(page, 0)
    await expect.poll(async () => (await hero()).frame, { message: 'at the start it takes the new height' }).toBe(830)
    await page.setViewportSize({ width: 745, height: 390 })
    await expect.poll(async () => (await hero()).frame, { message: 'a turned phone is a new window' }).toBe(390)
    await context.close()
  })
})

test('a finger on the card scrolls the page up and down, and swings the card sideways', async ({ browser, browserName, baseURL }) => {
  test.skip(browserName !== 'chromium', 'only Chrome can be given real touches here')
  const context = await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce', baseURL })
  const page = await context.newPage()
  await open(page)
  const touch = await context.newCDPSession(page)
  const { x, y } = await middleOf(page)
  const swipe = async (dx: number, dy: number) => {
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    for (let i = 1; i <= 8; i++) {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (dx * i) / 8, y: y + (dy * i) / 8 }] })
      await page.waitForTimeout(40)
    }
  }
  const end = () => touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await swipe(70, 0)
  await expect.poll(async () => (await middleOf(page)).x - x, { timeout: 15_000 }).toBeGreaterThan(20)
  await end()
  expect(await page.evaluate(() => scrollY)).toBe(0)
  await swipe(0, -200)
  await end()
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(60)
  await context.close()
})

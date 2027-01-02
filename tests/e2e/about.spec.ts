import { expect, test, type Page } from '@playwright/test'

/**
 * About, and the way from the hero to it. Most checks ask for reduced motion: then there is no film, and the photo with
 * his crossed arms and all words are there at once.
 */
const SIZES = [
  [1920, 1080], [1464, 642], [1440, 900], [1280, 560], [1024, 768], [900, 600], [821, 560], // lines
  [1024, 1366], [1024, 1240], [834, 1194], [820, 1180], [768, 1024], [390, 844], [390, 745], [360, 640], [320, 568], // words on his suit
  [844, 390], [667, 375], [568, 320], // a phone held sideways
] as const
const SHORT = ['I map how it works together.', 'You get a draft to explore.', 'From screen to database.', 'I try to break it first.']

const stage = (page: Page) => page.locator('#about > div')
const film = (page: Page) => page.locator('#about video')
const heading = (page: Page) => page.getByRole('heading', { name: 'A good fit starts with listening.' })
const ready = (page: Page) =>
  expect(page.locator('[data-scene]')).not.toHaveAttribute('data-scene', 'waiting', { timeout: 45_000 })
/** 1: the end of the hero, where About stands in its place. More: so many heights of the window further. */
const go = (page: Page, place: number, further = 0) =>
  page.evaluate(([p, f]) => {
    const hero = document.getElementById('top')!
    const way = hero.offsetHeight - (hero.firstElementChild as HTMLElement).offsetHeight
    window.scrollTo({ top: way * p! + innerHeight * f!, behavior: 'instant' })
  }, [place, further])
const films = (page: Page) => {
  const asked: string[] = []
  page.on('request', (r) => void (/\.(mp4|webm)$/.test(r.url()) && asked.push(r.url())))
  return asked
}
/** What is cut off, what lies on something else, and how he stands */
const look = (page: Page) =>
  page.evaluate(() => {
    const stage = document.querySelector('#about > div')!
    // as wide as the words, as high as their lines
    const inner = (e: Element) => {
      const range = document.createRange()
      range.selectNodeContents(e)
      const { left, right, width } = range.getBoundingClientRect()
      const { top, bottom } = e.getBoundingClientRect()
      return { left, right, width, top, bottom }
    }
    const words = [...document.querySelectorAll('#about h2, #about h3, #about p')]
      .map((e) => ({ text: e.textContent!.trim().slice(0, 24), box: inner(e) }))
      .filter(({ box }) => box.width > 0)
    const menu = [...document.querySelectorAll('header a')].map((a) => (a.querySelector('svg') ?? a).getBoundingClientRect()).filter((b) => b.width > 0)
    const fixed = getComputedStyle(stage).position === 'sticky'
    const edge = stage.getBoundingClientRect()
    type Box = ReturnType<typeof inner>
    const hits = (a: Box, b: Box) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1
    const him = document.querySelector('#about img[alt^="Eric"]')!.getBoundingClientRect()
    return {
      fixed,
      shown: words.map((w) => w.text),
      cut: words.filter(({ box }) => box.left < 0 || box.right > innerWidth || (fixed && (box.top < 0 || box.bottom > edge.bottom))).map((w) => w.text),
      onEachOther: words.flatMap((a, i) => words.slice(i + 1).filter((b) => hits(a.box, b.box)).map((b) => `${a.text} / ${b.text}`)),
      onMenu: fixed ? words.filter((w) => menu.some((m) => hits(w.box, m))).map((w) => w.text) : [],
      // his legs end at 1342 of 1344 in the photo
      belowHim: him.width ? edge.bottom - him.bottom : 0,
      // his hair begins at 125 in the photo of 840 x 1344
      overHim: him.top + (125 * him.width) / 840 - document.querySelector('#about h2')!.parentElement!.getBoundingClientRect().bottom,
      // his hands end at 925
      underHands: Math.min(...[...document.querySelectorAll('#about h3')].map((e) => e.getBoundingClientRect().top)) - him.top - (925 * him.width) / 840,
      lowest: Math.max(...words.map((w) => w.box.bottom)),
      lines: [...document.querySelectorAll('#about i')].map((e) => Math.round(e.getBoundingClientRect().width)).filter(Boolean),
    }
  })

test.describe('at rest', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })

  for (const [width, height] of SIZES)
    test(`everything can be read at ${width} × ${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await page.goto('/')
      await ready(page)
      await go(page, 1, 0.02)
      await expect(heading(page)).toBeInViewport({ ratio: 1 })
      const now = await look(page)
      expect(now).toMatchObject({ fixed: true, cut: [], onEachOther: [], onMenu: [] })
      for (const word of ['PLAN', 'DESIGN', 'BUILD', 'TEST']) expect(now.shown).toContain(word)
      expect(now.belowHim, 'he reaches the lower edge').toBeLessThanOrEqual(0)
      const wide = width > 820 && height >= 560 && width > (height * 5) / 6
      if (!wide && height >= 560) {
        expect(now.overHim, 'he stands directly below the words').toBeGreaterThan(0)
        expect(now.overHim, 'he stands directly below the words').toBeLessThan(40)
        expect(now.underHands, 'the other words stand below his hands').toBeGreaterThanOrEqual(0)
      }
      expect(now.lines).toHaveLength(wide ? 8 : 0)
      const short = wide ? width < 960 : width > 560 && height < 560 ? true : height >= 780
      for (const text of SHORT) await expect(page.getByText(text)).toBeVisible({ visible: short })
      // The hero is gone, and does not lie over the words.
      expect(await page.evaluate(() => {
        const box = document.querySelector('#about h2')!.getBoundingClientRect()
        return document.elementFromPoint(box.left + 20, box.bottom - 12)?.tagName
      })).toBe('H2')
    })

  for (const [width, height, size] of [[1440, 900, 24], [1440, 900, 32], [390, 844, 20], [390, 844, 32], [320, 380, 16], [640, 260, 16]])
    test(`very large text and very small windows stay readable: ${width} × ${height}, ${size} pixels`, async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', 'only Chrome can be given another size of text here')
      await page.setViewportSize({ width: width!, height: height! })
      const tools = await page.context().newCDPSession(page)
      await tools.send('Page.enable')
      await tools.send('Page.setFontSizes', { fontSizes: { standard: size, fixed: size } })
      await page.goto('/')
      await ready(page)
      await go(page, 1, 0.02)
      const now = await look(page)
      expect(now).toMatchObject({ cut: [], onEachOther: [], onMenu: [] })
      expect(now.shown.length).toBeGreaterThan(6)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    })

  test('there is no film, and no photo of the film is shown', async ({ page }) => {
    const asked = films(page)
    await page.goto('/')
    await ready(page)
    await go(page, 1, 0.3)
    await expect(stage(page)).toHaveAttribute('data-film', 'over')
    await expect(film(page)).toHaveCount(0)
    await expect(page.locator('#about img')).toHaveCount(1)
    await page.waitForTimeout(500)
    expect(asked).toEqual([])
  })

  test('a link leads to About, and it is not behind the hero', async ({ page }) => {
    await page.goto('/#about')
    await ready(page)
    await expect(heading(page)).toBeInViewport({ ratio: 1 })
    await expect.poll(() => page.evaluate(() => {
      const box = document.querySelector('#about h2')!.getBoundingClientRect()
      return document.elementFromPoint(box.left + 20, box.bottom - 12)?.tagName
    })).toBe('H2')
  })

  test('with reduced motion nobody stops in the middle of a change', async ({ page }) => {
    await page.goto('/')
    await ready(page)
    for (const [place, hero] of [[0.9, '1'], [0.945, '0'], [0.9, '1']] as const) {
      await go(page, place)
      await expect.poll(() => page.locator('#top').evaluate((e) => getComputedStyle(e).opacity)).toBe(hero)
    }
    // it goes softly, not from one picture to the next
    await page.waitForTimeout(400)
    await go(page, 0.945)
    await expect.poll(() => page.locator('#top').evaluate((e) => e.getAnimations().length), { intervals: [20] }).toBe(1)
  })

  for (const [width, height] of [[1440, 900], [390, 844], [844, 390]] as const)
    test(`the menu leaves together with About, ${width} × ${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await page.goto('/')
      await ready(page)
      const tops = () =>
        page.evaluate(() => ['header', '#about > div'].map((q) => document.querySelector(q)!.getBoundingClientRect().top))
      await go(page, 1, 0.5)
      const [menu, about] = await tops()
      expect(about).toBe(0)
      for (const further of [1.35, 1.5, 1.9]) {
        await go(page, 1, further)
        const [m, a] = await tops()
        expect(m! - a!).toBeCloseTo(menu!, 0)
      }
      expect((await tops())[1], 'About is on its way out').toBeLessThan(-100)
    })

  for (const [from, to] of [[[844, 390], [390, 844]], [[390, 844], [844, 390]], [[1440, 900], [1920, 1080]], [[1440, 900], [900, 600]]] as const)
    test(`another window keeps the place: ${from.join(' × ')} to ${to.join(' × ')}`, async ({ page }) => {
      const way = () => page.evaluate(() => -document.getElementById('about')!.getBoundingClientRect().top / innerHeight)
      for (const further of [0.05, 0.6]) {
        await page.setViewportSize({ width: from[0], height: from[1] })
        await page.goto('/')
        await ready(page)
        await go(page, 1, further)
        await page.waitForTimeout(600)
        const before = await way()
        await page.setViewportSize({ width: to[0], height: to[1] })
        await expect.poll(async () => Math.abs((await way()) - before)).toBeLessThan(0.02)
        await page.waitForTimeout(300)
        expect(Math.abs((await way()) - before), 'and it stays there').toBeLessThan(0.02)
        await expect(heading(page)).toBeInViewport({ ratio: 1 })
      }
    })

  // The window of a phone with the bars of the browser, and without them: small and large iPhones, and an Android phone.
  for (const [width, seen, tall] of [[375, 553, 628], [390, 664, 745], [430, 739, 838], [360, 560, 616], [412, 785, 841], [430, 850, 920]] as const)
    test(`behind the bars of a phone the words stay readable: ${width} × ${seen} of ${tall}`, async ({ page }) => {
      await page.setViewportSize({ width, height: tall })
      await page.goto('/')
      await ready(page)
      await page.addStyleTag({ content: `:has(> #top) { --h: ${seen}px !important; --tall: ${tall}px !important }` })
      await page.waitForTimeout(600)
      await go(page, 1, 0.05)
      const now = await look(page)
      expect(now).toMatchObject({ fixed: true, cut: [], onEachOther: [], onMenu: [] })
      expect(now.lowest, 'above the bars').toBeLessThanOrEqual(seen)
      expect(now.underHands, 'below his hands').toBeGreaterThanOrEqual(0)
      expect(now.overHim).toBeGreaterThan(0)
      expect(now.belowHim, 'he reaches the lower edge').toBeLessThanOrEqual(0)
      expect(await stage(page).evaluate((e) => e.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(tall)
    })
})

test.describe('with the film', () => {
  test('it plays once when the visitor arrives, and then everything is there', async ({ page, browserName }) => {
    await page.goto('/')
    await ready(page)
    await expect(stage(page)).toHaveAttribute('data-film', 'waiting')
    await go(page, 1, 0.01)
    await expect(stage(page)).not.toHaveAttribute('data-film', 'waiting')
    if (browserName === 'chromium') {
      await expect.poll(() => film(page).evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0.3)
      // the words wait for the end of the film
      expect(await page.locator('#about li').first().evaluate((e) => getComputedStyle(e).opacity)).toBe('0')
    }
    await expect(stage(page)).toHaveAttribute('data-film', 'over', { timeout: 30_000 })
    await expect(film(page)).toHaveCount(0)
    await expect(page.locator('#about img')).toHaveCount(1)
    expect(await look(page)).toMatchObject({ cut: [], onEachOther: [] })
    for (const e of await page.locator('#about li').all()) expect(await e.evaluate((x) => getComputedStyle(x).opacity)).toBe('1')
    await go(page, 0)
    await go(page, 1, 0.01)
    await page.waitForTimeout(300)
    await expect(stage(page)).toHaveAttribute('data-film', 'over')
  })

  test('coming back from another page, or with a link to About, everything is there at once', async ({ page }) => {
    await page.route(/\.(mp4|webm)$/, (route) => route.abort())
    await page.goto('/')
    await ready(page)
    await go(page, 1, 0.01)
    await expect(stage(page)).toHaveAttribute('data-film', 'over', { timeout: 15_000 })
    // writes down if the words were ever taken away
    const watchWords = () => {
      const look = () => {
        const state = document.querySelector<HTMLElement>('#about > div')?.dataset.film
        if (state && state !== 'over') document.documentElement.dataset.hidden = state
        requestAnimationFrame(look)
      }
      requestAnimationFrame(look)
    }
    const hidden = () => page.evaluate(() => document.documentElement.dataset.hidden)
    await page.getByRole('link', { name: 'View all projects' }).evaluate((a: HTMLElement) => a.click())
    await expect(page.getByRole('heading', { name: 'All projects' })).toBeVisible()
    await page.evaluate(watchWords)
    await page.goBack()
    await expect(heading(page)).toBeInViewport({ ratio: 1 })
    await page.waitForTimeout(300)
    expect(await hidden(), 'after Back').toBeUndefined()
    await page.addInitScript(watchWords)
    await page.goto('/projects')
    await page.goto('/#about')
    await ready(page)
    await expect(heading(page)).toBeInViewport({ ratio: 1 })
    expect(await hidden(), 'with #about').toBeUndefined()
  })

  test('a visitor who stops while the hero fades does not see him twice', async ({ page }) => {
    await page.route(/\.(mp4|webm)$/, (route) => route.abort())
    await page.goto('/')
    await ready(page)
    await go(page, 0.965)
    await expect(stage(page)).toHaveAttribute('data-film', 'over', { timeout: 15_000 })
    await expect
      .poll(() => page.locator('[data-scene] img[src*="about-first"]').evaluate((e) => Number(getComputedStyle(e).opacity)))
      .toBeLessThan(0.01)
  })

  test('it is loaded only after the hero can be seen', async ({ page }) => {
    const asked = films(page)
    await page.route(/hero.*\.js$/i, async (route) => {
      await new Promise((done) => setTimeout(done, 1500))
      await route.continue()
    })
    await page.goto('/')
    expect(await page.locator('[data-scene]').getAttribute('data-scene')).toBe('waiting')
    expect(asked).toEqual([])
    await ready(page)
    await expect(film(page)).toHaveCount(1)
  })

  test('if it cannot be loaded, the words come anyway', async ({ page }) => {
    await page.route(/\.(mp4|webm)$/, (route) => route.abort())
    await page.goto('/')
    await ready(page)
    await go(page, 1, 0.01)
    await expect(stage(page)).toHaveAttribute('data-film', 'over', { timeout: 15_000 })
    for (const e of await page.locator('#about li').all()) expect(await e.evaluate((x) => getComputedStyle(x).opacity)).toBe('1')
  })

  test('if the photo is late too, the words come and stay, and he is always there', async ({ page }) => {
    let send = () => {}
    const later = new Promise<void>((done) => (send = done))
    await page.route(/\.(mp4|webm)$/, (route) => route.abort())
    await page.route(/about-crossed/, async (route) => {
      await later
      await route.continue()
    })
    await page.goto('/')
    await ready(page)
    await go(page, 1, 0.01)
    const word = page.locator('#about li').first()
    await expect.poll(() => word.evaluate((e) => getComputedStyle(e).opacity), { timeout: 15_000 }).toBe('1')
    await expect(page.locator('#about img[src*="about-first"]')).toBeVisible()
    send()
    await expect(stage(page)).toHaveAttribute('data-film', 'over', { timeout: 15_000 })
  })

  test('a photo that cannot be loaded does not take his place', async ({ page }) => {
    await page.route(/\.(mp4|webm)$|about-crossed/, (route) => route.abort())
    await page.goto('/')
    await ready(page)
    await go(page, 1, 0.01)
    const word = page.locator('#about li').first()
    await expect.poll(() => word.evaluate((e) => getComputedStyle(e).opacity), { timeout: 15_000 }).toBe('1')
    await page.waitForTimeout(500)
    await expect(page.locator('#about img[src*="about-first"]')).toBeVisible()
  })

  test('if it stops in the middle, as on an iPhone that was locked, the words come anyway', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Chrome surely plays the film here')
    await page.goto('/')
    await ready(page)
    await go(page, 1, 0.01)
    await expect.poll(() => film(page).evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0.3)
    await film(page).evaluate((v: HTMLVideoElement) => v.pause())
    await page.waitForTimeout(500)
    await expect(stage(page)).toHaveAttribute('data-film', 'playing')
    await expect(stage(page)).toHaveAttribute('data-film', 'over', { timeout: 15_000 })
  })

  test('a visitor who scrolls on sees it faster', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Chrome surely plays the film here')
    await page.goto('/')
    await ready(page)
    await go(page, 1, 0.01)
    await expect.poll(() => film(page).evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0.1)
    expect(await film(page).evaluate((v: HTMLVideoElement) => v.playbackRate)).toBe(1)
    await go(page, 1, 0.7)
    await expect.poll(() => film(page).evaluate((v: HTMLVideoElement) => v.playbackRate)).toBeGreaterThan(2)
  })

  test('a visitor who saves data gets the photo', async ({ page }) => {
    const asked = films(page)
    await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true }))
    await page.goto('/')
    await ready(page)
    await go(page, 1, 0.01)
    await expect(stage(page)).toHaveAttribute('data-film', 'over')
    await expect(heading(page)).toBeInViewport({ ratio: 1 })
    expect(asked).toEqual([])
  })

  for (const [width, height] of [[1440, 900], [1464, 642], [768, 1024], [390, 844], [844, 390]] as const)
    test(`the camera ends exactly where he stands in About, ${width} × ${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await page.goto('/')
      await ready(page)
      await go(page, 0.9)
      await expect.poll(async () => {
        const [a, b] = await page.evaluate(() => ['[data-scene] img[src*="about-first"]', '#about img[src*="about-first"]'].map((q) => {
          const { left, width, top } = document.querySelector(q)!.getBoundingClientRect()
          // About still has a small way to go until it stands at the upper edge
          return [left, width, top - document.querySelector(q)!.closest('section')!.firstElementChild!.getBoundingClientRect().top]
        }))
        return Math.max(...a!.map((v, i) => Math.abs(v - b![i]!)))
      }, { timeout: 15_000 }).toBeLessThan(0.6)
    })

  test('on the way back his arms stay crossed until the camera comes near', async ({ page }) => {
    await page.route(/\.(mp4|webm)$/, (route) => route.abort())
    await page.goto('/')
    await ready(page)
    await go(page, 1, 0.01)
    await expect(stage(page)).toHaveAttribute('data-film', 'over', { timeout: 15_000 })
    const seen = (name: string) =>
      page.locator(`[data-scene] img[src*="${name}"]`).evaluate((e) => Number(getComputedStyle(e).opacity))
    await go(page, 0.9)
    await expect.poll(() => seen('about-crossed')).toBeGreaterThan(0.99)
    await expect.poll(() => seen('about-first')).toBeLessThan(0.01)
    await go(page, 0.7)
    await expect.poll(() => seen('about-first')).toBeGreaterThan(0.99)
    await expect.poll(() => seen('about-crossed')).toBeLessThan(0.01)
  })
})

test('without JavaScript About is complete', async ({ browser, baseURL }) => {
  const page = await (await browser.newContext({ javaScriptEnabled: false, baseURL })).newPage()
  await page.goto('/')
  await heading(page).scrollIntoViewIfNeeded()
  await expect(heading(page)).toBeVisible()
  await expect(page.getByText('I map how everything works')).toBeVisible()
  await expect(page.getByRole('img', { name: /arms crossed/ })).toBeVisible()
  await page.context().close()
})

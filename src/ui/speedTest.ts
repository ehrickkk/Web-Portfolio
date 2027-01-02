import { isAsleep, picturesDrawn } from '../engine/loop'
import { trial } from '../engine/trial'

/** milliseconds for each try: first the phone gets used to it, then it is measured */
const SETTLE = 400
const MEASURE = 1300

interface Try {
  name: string
  set?: Partial<typeof trial>
  /** a rule for the page, only during this try */
  css?: string
}
const SHARP = { part: 1 }
const TRIES: Try[] = [
  { name: 'as visitors see it' },
  { name: 'sharp', set: SHARP },
  { name: 'pixels 0.7', set: { part: 0.7 } },
  { name: 'pixels 0.5', set: { part: 0.5 } },
  { name: 'sharp, no suit', set: { ...SHARP, suit: false } },
  { name: 'sharp, no name', set: { ...SHARP, pins: false } },
  { name: 'sharp, no card', set: { ...SHARP, card: false } },
  { name: 'nothing drawn', set: { ...SHARP, suit: false, pins: false, card: false } },
  { name: 'sharp, plain menu', set: SHARP, css: ':has(> header) { mix-blend-mode: normal !important }' },
  { name: 'sharp, no page below', set: SHARP, css: '[data-scene] [class*=page] { display: none !important }' },
  { name: 'sharp again', set: SHARP },
]

/** The name of the graphics chip, if the browser tells it. */
function chip(): string {
  const gl = document.createElement('canvas').getContext('webgl2')
  const more = gl?.getExtension('WEBGL_debug_renderer_info')
  const name = gl ? String(gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : 'none'
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  return name.replace(/^ANGLE \((.*)\)$/, '$1').slice(0, 72)
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

/**
 * A test on a real phone without a cable: the card swings by itself, and each time something else is left out. What is
 * faster without a part shows what that part costs. Only with ?speed=test at the end of the address; goes away in step 9.
 */
export async function testSpeed() {
  const box = document.createElement('output')
  box.id = 'speed'
  box.style.cssText =
    'position:fixed;z-index:20;left:8px;right:8px;bottom:8px;padding:10px 12px;border-radius:8px;background:#fff;color:#101110;font:600 12px/1.5 ui-monospace,monospace;white-space:pre-wrap;pointer-events:none;letter-spacing:0'
  box.textContent = 'Speed test. Please do not touch the page.'
  document.body.append(box)
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    box.textContent = 'The speed test needs movement. Please switch off "Reduce motion" or "Remove animations" in the settings of the phone.'
    return
  }
  const card = () => document.getElementById('card')
  const began = performance.now()
  while (!card() || !document.querySelector('[data-scene="3d"]') || !isAsleep() || !picturesDrawn()) {
    if (performance.now() - began > 30_000) {
      box.textContent = 'The speed test needs the 3D hero at the top of the page. Please load the page again.'
      return
    }
    await wait(200)
  }
  const plain = { ...trial }
  const rows: string[] = []
  const rule = document.createElement('style')
  document.head.append(rule)
  let side = false
  const push = () => {
    side = !side
    card()?.dispatchEvent(new KeyboardEvent('keydown', { key: side ? 'ArrowRight' : 'ArrowLeft', bubbles: true }))
  }
  for (const [i, { name, set, css }] of TRIES.entries()) {
    box.textContent = `Speed test ${i + 1} of ${TRIES.length}. Please do not touch the page.`
    Object.assign(trial, plain, set)
    rule.textContent = css ?? ''
    push()
    const swing = setInterval(push, 600)
    await wait(i ? SETTLE : 2500)
    const times = await measure()
    clearInterval(swing)
    const average = times.took / times.pictures
    rows.push(
      `${name.padEnd(21)}${average.toFixed(1).padStart(6)}${(times.spent / times.pictures).toFixed(1).padStart(6)}${String(Math.round(times.slowest)).padStart(6)}`,
    )
  }
  Object.assign(trial, plain)
  rule.remove()
  box.dataset.done = 'true'
  box.textContent = [
    'Speed test ready. Please take a screenshot.',
    `${'ms for one picture'.padEnd(21)}   all  code  most`,
    ...rows,
    chip(),
    `${navigator.hardwareConcurrency} cores, ${innerWidth} x ${innerHeight}, ${Math.round(devicePixelRatio * 100) / 100}x`,
  ].join('\n')
}

async function measure(): Promise<{ took: number; pictures: number; slowest: number; spent: number }> {
  return new Promise((done) => {
    let first = 0
    let last = 0
    let pictures = 0
    let slowest = 0
    let spent = 0
    const look = (now: number) => {
      if (first) {
        pictures++
        slowest = Math.max(slowest, now - last)
      } else {
        first = now
        spent = trial.spent
      }
      last = now
      if (now - first < MEASURE) requestAnimationFrame(look)
      else done({ took: now - first, pictures, slowest, spent: trial.spent - spent })
    }
    requestAnimationFrame(look)
  })
}

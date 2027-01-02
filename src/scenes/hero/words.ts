import { clamp } from '../shared/math'
import type { Plan } from './plan'

const SVG = 'http://www.w3.org/2000/svg'
const rise = (t: number) => 1 - (1 - clamp(t)) ** 4

export type Span = (from: number, to: number) => [left: number, right: number] | null

/** One word in flat letters: outside moves with the camera, inside comes up from below. */
export interface FlatWord {
  outside: HTMLElement
  inside: HTMLElement
  svg: SVGSVGElement
  path: SVGPathElement
}

export function flatWord(parent: HTMLElement, className: string): FlatWord {
  const outside = document.createElement('div')
  outside.className = className
  const inside = document.createElement('div')
  const svg = document.createElementNS(SVG, 'svg')
  const path = document.createElementNS(SVG, 'path')
  svg.append(path)
  inside.append(svg)
  outside.append(inside)
  parent.append(outside)
  return { outside, inside, svg, path }
}

/**
 * ERIC and LOR. Before the card falls they stand together as one name. The card lands between them and pushes them
 * apart, and a card that swings into a word pushes it a little further.
 */
export class Words {
  /** the inner ends of the two words now */
  private x: [number, number] = [0, 0]
  private v: [number, number] = [0, 0]
  private plan: Plan
  private readonly flat: [FlatWord, FlatWord]
  private readonly calm: boolean

  constructor(flat: [FlatWord, FlatWord], plan: Plan, calm: boolean) {
    this.flat = flat
    this.calm = calm
    this.plan = plan
    this.size(plan)
  }

  size(plan: Plan) {
    this.plan = plan
    this.flat.forEach(({ svg, path }, i) => {
      svg.style.height = `${plan.cap}px`
      svg.style.top = `${plan.top}px`
      svg.style.clipPath = 'inset(-3% -9999px)'
      path.setAttribute('d', plan.words[i].path)
    })
    this.settle()
  }

  /** At once where they stand while the card hangs still. */
  settle() {
    this.x = [...this.plan.apart]
    this.v = [0, 0]
    this.show(0, 0)
  }

  together() {
    this.x = [...this.plan.together]
    this.v = [0, 0]
  }

  /** The left edge of each word now. */
  get left(): [number, number] {
    return [this.x[0] - this.plan.words[0].width, this.x[1]]
  }

  private goal(span: Span): [number, number] {
    const { cap, top, clear, apart, together, upright } = this.plan
    const hanging = span(top, top + cap)
    const more = cap * 0.4
    if (!hanging) return together
    const a = hanging[0] - clear
    const b = hanging[1] + clear
    if (!upright)
      return [Math.min(apart[0], Math.max(a, apart[0] - more)), Math.max(apart[1], Math.min(b, apart[1] + more))]
    return [
      clamp(a, apart[0] - more, Math.max(together[0], apart[0])),
      clamp(b, Math.min(together[1], apart[1]), apart[1] + more),
    ]
  }

  /** age: seconds since the start. Says whether something still moves. */
  step(seconds: number, span: Span, age: number): boolean {
    const goal = this.calm ? this.plan.apart : this.goal(span)
    let busy = false
    for (const i of [0, 1] as const) {
      const n = Math.max(1, Math.round(seconds * 240))
      const h = seconds / n
      for (let k = 0; k < n; k++) {
        this.v[i] += ((goal[i] - this.x[i]) * 230 - this.v[i] * 23) * h
        this.x[i] += this.v[i] * h
      }
      if (Math.abs(goal[i] - this.x[i]) < 0.05 && Math.abs(this.v[i]) < 1) {
        this.x[i] = goal[i]
        this.v[i] = 0
      } else busy = true
    }
    if (this.calm) this.show(0, 0)
    else this.show(1 - rise(age / 0.62), 1 - rise((age - 0.08) / 0.62))
    return busy || age < 0.9
  }

  private show(...below: [number, number]) {
    const left = this.left
    this.flat.forEach(({ svg, path }, i) => {
      svg.style.transform = `translateX(${left[i].toFixed(2)}px)`
      path.style.transform = `translateY(${(below[i] * this.plan.cap * 1.06).toFixed(2)}px)`
    })
  }
}

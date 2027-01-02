/**
 * The only drawing loop of the site. Every scene asks for pictures here, and it sleeps when nothing moves,
 * so a page that stands still costs no battery.
 */

import { trial } from './trial'

/** took: real milliseconds since the last picture, or 0 for the first one after a sleep */
type Draw = (seconds: number, took: number) => boolean

export interface Loop {
  /** something changed: draw again until everything stands still */
  poke(): void
  /** out of sight: nothing is drawn, whatever happens */
  awake(on: boolean): void
  stop(): void
}

interface Task {
  draw: Draw
  last: number
  idle: number
  running: boolean
  awake: boolean
}

/** pictures that are still drawn after the last movement */
const AFTER = 30
/**
 * Seconds that one picture may move things on. A slow phone shows fewer pictures, but everything keeps its real speed.
 * Only after a real stop, a tenth of a second and more, things go on from where they were.
 */
const LONGEST = 0.1
const tasks = new Set<Task>()
const listeners = new Set<() => void>()
let frame = 0
let total = 0

/** How many pictures were drawn since the start. Stands still when nothing moves. */
export const picturesDrawn = () => total
/** Nothing moves, and no picture is asked for. */
export const isAsleep = () => ![...tasks].some((t) => t.running)

function tick(now: number) {
  frame = 0
  const start = performance.now()
  let drawn = false
  for (const task of tasks) {
    if (!task.running) continue
    const took = task.last ? now - task.last : 0
    const seconds = took ? Math.min(LONGEST, took / 1000) : 1 / 60
    task.last = now
    task.idle = task.draw(seconds, took) ? 0 : task.idle + 1
    drawn = true
    if (task.idle > AFTER) task.running = false
  }
  if (drawn) {
    total++
    for (const tell of listeners) tell()
    trial.spent += performance.now() - start
  }
  next()
}

function next() {
  if (!frame && !document.hidden && [...tasks].some((t) => t.running)) frame = requestAnimationFrame(tick)
}

function wake(task: Task) {
  task.idle = 0
  if (!task.awake) return
  if (!task.running) {
    task.running = true
    task.last = 0
  }
  next()
}

const onVisible = () => {
  if (document.hidden) return
  for (const task of tasks) {
    task.last = 0
    wake(task)
  }
}

export function drawLoop(draw: Draw): Loop {
  const task: Task = { draw, last: 0, idle: 0, running: false, awake: true }
  if (!tasks.size) document.addEventListener('visibilitychange', onVisible)
  tasks.add(task)
  wake(task)
  return {
    poke: () => wake(task),
    awake(on) {
      if (on === task.awake) return
      task.awake = on
      if (on) wake(task)
      else task.running = false
    },
    stop() {
      tasks.delete(task)
      task.running = false
      if (!tasks.size) document.removeEventListener('visibilitychange', onVisible)
    },
  }
}

/** Called after every picture, for example to keep a button exactly over the card. */
export function afterDraw(tell: () => void): () => void {
  listeners.add(tell)
  return () => void listeners.delete(tell)
}

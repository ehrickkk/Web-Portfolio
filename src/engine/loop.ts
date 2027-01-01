/**
 * The only drawing loop of the site. Every scene asks for pictures here, and it sleeps when nothing moves,
 * so a page that stands still costs no battery.
 */
type Draw = (seconds: number, now: number) => boolean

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
const tasks = new Set<Task>()
const listeners = new Set<() => void>()
let frame = 0
let total = 0

/** How many pictures were drawn since the start. Stands still when nothing moves. */
export const picturesDrawn = () => total

function tick(now: number) {
  frame = 0
  let drawn = false
  for (const task of tasks) {
    if (!task.running) continue
    const seconds = task.last ? Math.min(0.034, (now - task.last) / 1000) : 1 / 60
    task.last = now
    task.idle = task.draw(seconds, now) ? 0 : task.idle + 1
    drawn = true
    if (task.idle > AFTER) task.running = false
  }
  if (drawn) {
    total++
    for (const tell of listeners) tell()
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
  if (!document.hidden) for (const task of tasks) wake(task)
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

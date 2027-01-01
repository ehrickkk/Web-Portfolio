export type Draw2D = (ctx: CanvasRenderingContext2D) => void

export function canvas2d(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('This browser cannot draw in 2D')
  return ctx
}

/** Lets the browser answer the visitor between two long pieces of work. */
export const pause = () => new Promise<void>((done) => setTimeout(done))

/** Waits for fonts and pictures, but never for long. */
export const soon = (waiting: Promise<unknown>[], ms = 2500) =>
  Promise.race([Promise.allSettled(waiting), new Promise((done) => setTimeout(done, ms))])

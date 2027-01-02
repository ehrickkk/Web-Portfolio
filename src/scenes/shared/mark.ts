/** The EL mark, point for point from logo/EL.svg (63 wide, ink from y 4 to y 38). Never redraw it. */
export const MARK_WIDTH = 63
export const MARK_HEIGHT = 34
const TOP = 4
type Point = readonly [x: number, y: number]
const PARTS: readonly (readonly Point[])[] = [
  [[0, 4], [33, 4], [29, 12], [0, 12]],
  [[0, 17], [26, 17], [22, 25], [0, 25]],
  [[0, 30], [19, 30], [15, 38], [0, 38]],
  [[38, 4], [48, 4], [35, 30], [63, 30], [59, 38], [21, 38]],
]

/** The outlines with their top left corner at 0, 0, scaled to `width`. */
export const markOutlines = (width: number): Point[][] => {
  const unit = width / MARK_WIDTH
  return PARTS.map((part) => part.map(([x, y]) => [x * unit, (y - TOP) * unit]))
}

export function drawMark(ctx: CanvasRenderingContext2D, x: number, y: number, width: number) {
  ctx.beginPath()
  for (const part of markOutlines(width)) {
    part.forEach(([px, py], i) => (i ? ctx.lineTo(x + px, y + py) : ctx.moveTo(x + px, y + py)))
    ctx.closePath()
  }
  ctx.fill()
}

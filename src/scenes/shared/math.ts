export const clamp = (v: number, min = 0, max = 1) => (v < min ? min : v > max ? max : v)
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** A soft step: 0 up to `from`, 1 after `to`. */
export function ramp(from: number, to: number, v: number): number {
  const t = clamp((v - from) / (to - from))
  return t * t * (3 - 2 * t)
}

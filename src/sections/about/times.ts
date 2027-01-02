/** The film of About: 4.8 seconds. Every number is a second in it, and part of the approved look (A28). */
export const LENGTH = 4.78
/** from here on his arms are crossed */
export const CROSSED = 2.6
type Cue = readonly [from: number, to: number]

/** When heading, words and lines appear. The lines stand in the order of About.module.css. */
export const CUES = {
  start: [0.05, 0.75],
  words: { PLAN: [3.85, 4.15], DESIGN: [4.15, 4.4], BUILD: [4.35, 4.6], TEST: [4.5, 4.78] },
  study: [4.3, 4.78],
  lines: [
    [3.45, 3.75], // his ear to "listening"
    [3.65, 3.95], // his head to PLAN
    [4, 4.15], [4.15, 4.3], // his pocket to DESIGN: on the suit, on the page
    [4.38, 4.5], [4.2, 4.38], // his hand to BUILD: on the page, on the suit
    [4.4, 4.5], [4.5, 4.65], // his other hand to TEST: on the suit, on the page
  ],
} as const satisfies { start: Cue; words: Record<string, Cue>; study: Cue; lines: readonly Cue[] }

/** About stands still for so many heights of the window. */
export const STAYS = 1.45
/** The film begins when the hero has half faded away: so far About has stood already, in heights of the window. */
export const ARRIVED = 0.079

/** A visitor who scrolls on sees the film faster, so that nobody misses the words. way: heights of the window scrolled in About */
export function rateAt(way: number): number {
  const t = Math.min(1, Math.max(0, (way / STAYS - 0.12) / (0.5 - 0.12)))
  return 1 + 1.8 * t * t * (3 - 2 * t)
}

/**
 * The rules for everything in `content/`. They are checked when the site is built (scripts/read-content.ts),
 * so a mistake stops the build and the site that is online stays as it is.
 * The browser never loads this file: it only gets the checked data and the types.
 */
import { z } from 'zod'

const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1, 'must not be empty')
    .max(max, `must not be longer than ${max} characters`)
    .refine((s) => !/<[a-z/!]/i.test(s), 'must be plain text, without HTML')

/** `https://…`, or an address of this site: one `/` at the start (not two), or `#`. */
export const address = z
  .string()
  .max(300)
  .refine(
    (s) => /^https:\/\/[^\s/]+\.[^\s]+$/.test(s) || /^\/(?![/\\])\S*$/.test(s) || /^#[\w-]+$/.test(s),
    'must start with https://, with one / or with #',
  )
const web = z
  .string()
  .max(300)
  .refine((s) => /^https:\/\/[^\s/]+\.[^\s]+$/.test(s), 'must start with https://')

/** `2025` or `2026-07` */
const date = z.string().regex(/^\d{4}(-(0[1-9]|1[0-2]))?$/, { error: 'must look like 2025 or 2026-07', abort: true })
const id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'small letters, numbers and single dashes only')

/** A hex colour or one CSS gradient made of hex colours, angles and per cents. Nothing else gets into a style. */
export const colour = z
  .string()
  .max(200)
  .refine(
    (s) => /^#[0-9a-f]{6}$/i.test(s) || /^(linear|radial)-gradient\([#0-9a-z.,%\s-]+\)$/i.test(s),
    'must be a hex colour or a CSS gradient',
  )

const link = z.strictObject({ name: text(30), url: address })
const step = z.strictObject({ word: z.enum(['PLAN', 'DESIGN', 'BUILD', 'TEST']), text: text(80) })
const pair = z.tuple([text(40), text(40)])

export const siteSchema = z.strictObject({
  url: web.refine((s) => !s.endsWith('/'), 'without / at the end'),
  name: text(40),
  role: text(40),
  title: text(60),
  description: text(160),
  resume: address,
  email: z.email().max(80),
  openTo: text(80),
  reply: text(80),
  start: text(40),
  menuLabel: text(20),
  links: z.array(link).min(1).max(8),
  menu: z.array(z.strictObject({ name: text(20), to: address })).min(1).max(5),
  card: z.strictObject({ elSide: pair, portraitSide: pair, label: text(120) }),
  hero: z.strictObject({
    line: text(60),
    small: text(90),
    drag: text(20),
    turn: text(24),
    turnBack: text(24),
  }),
  // A new line in a text of About (\n) is where the line ends on a large window.
  about: z.strictObject({
    heading: text(60),
    intro: text(120),
    study: pair,
    studyShort: text(80),
    photo: text(160),
    steps: z
      .array(z.strictObject({ word: z.enum(['PLAN', 'DESIGN', 'BUILD', 'TEST']), text: text(80), short: text(40) }))
      .length(4),
  }),
  projects: z.strictObject({
    heading: text(30),
    all: text(30),
    viewAll: text(30),
    open: text(30),
    contribution: text(30),
    stack: text(30),
    background: text(30),
    live: text(30),
    code: text(30),
  }),
  experience: z.strictObject({ heading: text(30), sides: pair }),
  skills: z.strictObject({ heading: text(30), hint: text(80), index: text(30) }),
  contact: z.strictObject({ heading: text(40) }),
  notFound: z.strictObject({ heading: text(60), text: text(120), start: text(40) }),
})

export const projectSchema = z.strictObject({
  id,
  title: text(30),
  kind: text(30).optional(),
  meta: text(60).optional(),
  line: text(70).optional(),
  text: z.array(text(400)).max(4).default([]),
  contribution: z.array(text(400)).max(4).default([]),
  stack: z.array(text(40)).max(12).default([]),
  links: z.strictObject({ live: web.optional(), code: web.optional() }).default({}),
  color: colour.optional(),
  pictures: z
    .array(z.strictObject({ file: id, alt: text(160) }))
    .max(12)
    .default([]),
  steps: z.array(step).max(4).default([]),
  scroll: z
    .strictObject({
      place: z.int().min(1).max(3),
      length: z.number().min(1).max(3),
      land: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1), z.number().gt(0).max(1)]).optional(),
    })
    .optional(),
})

export const entrySchema = z
  .strictObject({ title: text(60), place: text(60), from: date, to: date.optional(), text: text(200).optional() })
  .refine((e) => !e.to || e.to.slice(0, e.from.length) >= e.from.slice(0, e.to.length), {
    message: 'the end must not be before the start',
    path: ['to'],
  })

export const skillsSchema = z.strictObject({
  keys: z
    .array(
      z.strictObject({
        position: z.int().min(1).max(12),
        name: text(30),
        short: text(14),
        symbol: id,
        project: text(30).optional(),
        line: text(140).optional(),
        inIndex: text(40).optional(),
      }),
    )
    .max(12),
  index: z.array(z.strictObject({ group: text(30), skills: z.array(text(40)).min(1) })).min(1),
})

export type Site = z.infer<typeof siteSchema>
export type Project = z.infer<typeof projectSchema>
export type Entry = z.infer<typeof entrySchema>
export type Skills = z.infer<typeof skillsSchema>
export interface Content {
  site: Site
  projects: Project[]
  roles: Entry[]
  awards: Entry[]
  skills: Skills
}

/** Names that are used twice, in the order of the second use. */
const twice = (names: string[]) => names.filter((n, i) => names.indexOf(n) !== i)

/** Rules between two files. Gives one readable line for each problem. */
export function crossCheck(c: Content, symbols: string[]): string[] {
  const bad: string[] = []
  const titles = new Set(c.projects.map((p) => p.title))
  const index = c.skills.index.flatMap((g) => g.skills)
  for (const n of twice(c.projects.map((p) => p.id))) bad.push(`projects.json: the id "${n}" is used twice`)
  for (const n of twice(c.projects.flatMap((p) => (p.scroll ? [String(p.scroll.place)] : []))))
    bad.push(`projects.json: place ${n} in the scroll is used twice`)
  for (const n of twice(c.skills.keys.map((k) => String(k.position)))) bad.push(`skills.json: position ${n} is used twice`)
  for (const n of twice(index)) bad.push(`skills.json: "${n}" stands twice in the index`)
  for (const k of c.skills.keys) {
    if (k.project && !titles.has(k.project))
      bad.push(`skills.json: key "${k.name}" names the project "${k.project}", which is not in projects.json`)
    if (!index.includes(k.inIndex ?? k.name)) bad.push(`skills.json: key "${k.name}" is not in the index`)
    if (!symbols.includes(k.symbol)) bad.push(`skills.json: key "${k.name}" needs content/symbols/${k.symbol}.svg`)
  }
  return bad
}

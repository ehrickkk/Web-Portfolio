/** Reads and checks the files in `content/`. Used by the build, the development server and the tests. */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { z } from 'zod'
import { crossCheck, entrySchema, projectSchema, siteSchema, skillsSchema, type Content } from '../src/content/schema.ts'

export class ContentError extends Error {
  readonly problems: string[]
  constructor(problems: string[]) {
    super(`The content has ${problems.length} mistake(s):\n${problems.map((p) => `  - ${p}`).join('\n')}`)
    this.name = 'ContentError'
    this.problems = problems
  }
}

export function readContent(dir: string): Content {
  const problems: string[] = []

  function read<S extends z.ZodType>(file: string, schema: S): z.output<S> {
    let raw: unknown
    try {
      raw = JSON.parse(readFileSync(join(dir, file), 'utf8'))
    } catch (e) {
      problems.push(`${file}: cannot be read (${e instanceof Error ? e.message : String(e)})`)
      return undefined as z.output<S>
    }
    const result = schema.safeParse(raw)
    if (result.success) return result.data
    for (const issue of result.error.issues) problems.push(`${file}: ${issue.path.join('.') || 'file'}: ${issue.message}`)
    return undefined as z.output<S>
  }

  const content: Content = {
    site: read('site.json', siteSchema),
    projects: read('projects.json', projectSchema.array().min(1)),
    roles: read('roles.json', entrySchema.array()),
    awards: read('awards.json', entrySchema.array()),
    skills: read('skills.json', skillsSchema),
  }
  if (!problems.length) {
    const symbols = readdirSync(join(dir, 'symbols')).map((f) => f.replace(/\.svg$/, ''))
    problems.push(...crossCheck(content, symbols))
  }
  if (problems.length) throw new ContentError(problems)
  return content
}

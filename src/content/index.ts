/** The only place that reads content. Everything here was checked when the site was built (schema.ts). */
import { awards, projects, roles, site, skills } from 'virtual:content'
import type { Project } from './schema'

export type { Entry, Project, Site, Skills } from './schema'
export { awards, projects, roles, site, skills }

/** The projects that come apart in the scroll, in their order. */
export const scrollProjects = projects
  .filter((p) => p.scroll)
  .sort((a, b) => (a.scroll?.place ?? 0) - (b.scroll?.place ?? 0))

export const findProject = (id: string | undefined): Project | undefined => projects.find((p) => p.id === id)
export const projectPath = (p: Project) => `/projects/${p.id}`

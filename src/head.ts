/** Title, description and link picture of every address. Used for the finished files and when the page changes in the browser. */
import { findProject, projects, site } from './content'

export interface Head {
  title: string
  description: string
  url: string
}

export function headOf(pathname: string): Head {
  const url = site.url + (pathname === '/' ? '/' : pathname.replace(/\/$/, ''))
  const named = (name: string, description = site.description): Head => ({
    title: `${name} | ${site.name}`,
    description,
    url,
  })
  if (pathname === '/') return { title: site.title, description: site.description, url }
  if (/^\/projects\/?$/.test(pathname))
    return named(site.projects.all, `${site.projects.all}: ${projects.map((p) => p.title).join(', ')}.`)
  const project = findProject(pathname.match(/^\/projects\/([^/]+)\/?$/)?.[1])
  return project ? named(project.title, project.line) : named(site.notFound.heading)
}

const escape = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c)

/** The same as HTML, for the finished files. */
export function headHtml(pathname: string): string {
  const { title, description, url } = headOf(pathname)
  const meta = (kind: 'name' | 'property', key: string, value: string) =>
    `<meta ${kind}="${key}" content="${escape(value)}" />`
  return [
    `<title>${escape(title)}</title>`,
    meta('name', 'description', description),
    `<link rel="canonical" href="${escape(url)}" />`,
    meta('property', 'og:type', 'website'),
    meta('property', 'og:site_name', site.name),
    meta('property', 'og:title', title),
    meta('property', 'og:description', description),
    meta('property', 'og:url', url),
    meta('property', 'og:image', `${site.url}/share.jpg`),
    meta('property', 'og:image:width', '1200'),
    meta('property', 'og:image:height', '630'),
    meta('name', 'twitter:card', 'summary_large_image'),
  ].join('\n    ')
}

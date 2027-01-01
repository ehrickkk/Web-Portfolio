/** The same pages for Node. scripts/prerender.ts writes them as finished files. */
import { StrictMode } from 'react'
import { prerenderToNodeStream } from 'react-dom/static'
import { StaticRouter } from 'react-router-dom'
import { App } from './App'
import { projectPath, projects } from './content'
import { headHtml } from './head'

/** Every address of the site. A new project in the content gets its page by itself. */
export const addresses = ['/', '/projects', ...projects.map(projectPath)]

export async function render(address: string): Promise<{ head: string; body: string }> {
  let problem: unknown
  const { prelude } = await prerenderToNodeStream(
    <StrictMode>
      <StaticRouter location={address}>
        <App />
      </StaticRouter>
    </StrictMode>,
    { onError: (e) => void (problem ??= e) },
  )
  let body = ''
  for await (const part of prelude) body += String(part)
  if (problem) throw problem
  return { head: headHtml(address), body }
}

import { Link, useParams } from 'react-router-dom'
import { findProject, site } from '../content'
import { Go } from '../ui/Go'
import { PlainPage } from '../ui/Plain'
import { plain } from '../ui/plainStyles'
import { NotFound } from './NotFound'

/** Plain until step 5. An empty field is left out. */
export function ProjectPage() {
  const project = findProject(useParams().id)
  if (!project) return <NotFound />
  const words = site.projects
  const { live, code } = project.links
  return (
    <PlainPage>
      <article className={plain.section}>
        <h1 className={plain.heading}>{project.title}</h1>
        {project.line && <p className={plain.text}>{project.line}</p>}
        {project.text.map((t) => (
          <p key={t} className={plain.text}>
            {t}
          </p>
        ))}
        {project.contribution.length > 0 && (
          <section className={plain.section}>
            <h2 className={plain.name}>{words.contribution}</h2>
            {project.contribution.map((t) => (
              <p key={t} className={plain.text}>
                {t}
              </p>
            ))}
          </section>
        )}
        {project.stack.length > 0 && (
          <section className={plain.section}>
            <h2 className={plain.name}>{words.stack}</h2>
            <p className={plain.text}>{project.stack.join(', ')}</p>
          </section>
        )}
        {project.meta && (
          <section className={plain.section}>
            <h2 className={plain.name}>{words.background}</h2>
            <p className={plain.text}>{project.meta}</p>
          </section>
        )}
        <p className={plain.links}>
          {live && <Go to={live}>{words.live}</Go>}
          {code && <Go to={code}>{words.code}</Go>}
          <Link to="/projects">{words.all}</Link>
        </p>
      </article>
    </PlainPage>
  )
}

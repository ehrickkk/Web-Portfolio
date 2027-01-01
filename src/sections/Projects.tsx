import { Link } from 'react-router-dom'
import { projectPath, projects, scrollProjects, site } from '../content'
import { PlainSection } from '../ui/Plain'
import { plain } from '../ui/plainStyles'

/** Plain until step 4. */
export function Projects() {
  return (
    <PlainSection id="projects" heading={site.projects.heading}>
      <ul className={plain.list}>
        {scrollProjects.map((p) => (
          <li key={p.id}>
            <h3 className={plain.name}>{p.title}</h3>
            {p.line && <p>{p.line}</p>}
            {p.meta && <p className={plain.small}>{p.meta}</p>}
            {p.steps.length > 0 && (
              <ul>
                {p.steps.map((s) => (
                  <li key={s.word}>
                    <b>{s.word}</b> {s.text}
                  </li>
                ))}
              </ul>
            )}
            <Link className={plain.link} to={projectPath(p)} aria-label={`${site.projects.open}: ${p.title}`}>
              {site.projects.open}
            </Link>
          </li>
        ))}
      </ul>
      {projects.length > scrollProjects.length && (
        <p className={plain.links}>
          <Link to="/projects">{site.projects.viewAll}</Link>
        </p>
      )}
    </PlainSection>
  )
}

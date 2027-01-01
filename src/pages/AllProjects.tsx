import { Link } from 'react-router-dom'
import { projectPath, projects, site } from '../content'
import { PlainPage } from '../ui/Plain'
import { plain } from '../ui/plainStyles'

/** Plain until step 5. */
export function AllProjects() {
  return (
    <PlainPage>
      <section className={plain.section}>
        <h1 className={plain.heading}>{site.projects.all}</h1>
        <ul className={plain.list}>
          {projects.map((p) => (
            <li key={p.id}>
              <h2 className={plain.name}>
                <Link to={projectPath(p)}>{p.title}</Link>
              </h2>
              {p.line && <p>{p.line}</p>}
              {p.kind && <p className={plain.small}>{p.kind}</p>}
            </li>
          ))}
        </ul>
      </section>
    </PlainPage>
  )
}

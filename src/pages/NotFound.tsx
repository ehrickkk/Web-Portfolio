import { Link } from 'react-router-dom'
import { site } from '../content'
import { PlainPage } from '../ui/Plain'
import { plain } from '../ui/plainStyles'

/**
 * Only for a wrong address inside the running page. A wrong address from outside gets the finished page
 * `public/404.html` with the real status 404.
 */
export function NotFound() {
  const { heading, text, start } = site.notFound
  return (
    <PlainPage>
      <section className={plain.section}>
        <h1 className={plain.heading}>{heading}</h1>
        <p className={plain.text}>{text}</p>
        <p className={plain.links}>
          <Link to="/">{start}</Link>
          <Link to="/projects">{site.projects.all}</Link>
        </p>
      </section>
    </PlainPage>
  )
}

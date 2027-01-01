import { site } from '../content'
import { plain } from '../ui/plainStyles'

/** Plain until step 2. */
export function Hero() {
  return (
    <section id="top" className={plain.section} aria-labelledby="name">
      <h1 id="name" className={plain.heading}>
        {site.name}
      </h1>
      <p className={plain.text}>{site.role}</p>
      <p className={plain.text}>{site.hero.line}</p>
      <p className={plain.text}>{site.hero.small}</p>
    </section>
  )
}

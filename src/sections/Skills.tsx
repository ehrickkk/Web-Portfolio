import { site, skills } from '../content'
import { PlainSection } from '../ui/Plain'
import { plain } from '../ui/plainStyles'

/** Plain until step 7. */
export function Skills() {
  return (
    <PlainSection id="skills" heading={site.skills.heading}>
      <ul className={plain.list}>
        {skills.keys.map((k) => (
          <li key={k.position}>
            <h3 className={plain.name}>{k.name}</h3>
            {k.project && <p className={plain.small}>{k.project}</p>}
            {k.line && <p>{k.line}</p>}
          </li>
        ))}
      </ul>
      <h3 className={plain.text}>{site.skills.index}</h3>
      <ul className={plain.list}>
        {skills.index.map((g) => (
          <li key={g.group}>
            <h4 className={plain.name}>{g.group}</h4>
            <p>{g.skills.join(', ')}</p>
          </li>
        ))}
      </ul>
    </PlainSection>
  )
}

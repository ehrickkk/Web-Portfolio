import { awards, roles, site, type Entry } from '../content'
import { period } from '../content/period'
import { PlainSection } from '../ui/Plain'
import { plain } from '../ui/plainStyles'

function Side({ name, entries }: { name: string; entries: Entry[] }) {
  if (!entries.length) return null
  return (
    <>
      <h3 className={plain.text}>{name}</h3>
      <ul className={plain.list}>
        {entries.map((e) => (
          <li key={`${e.title} ${e.place} ${e.from}`}>
            <h4 className={plain.name}>{e.title}</h4>
            <p>{e.place}</p>
            <p className={plain.small}>{period(e)}</p>
            {e.text && <p>{e.text}</p>}
          </li>
        ))}
      </ul>
    </>
  )
}

/** Plain until step 6. */
export function Experience() {
  const { heading, sides } = site.experience
  return (
    <PlainSection id="experience" heading={heading}>
      <Side name={sides[0]} entries={roles} />
      <Side name={sides[1]} entries={awards} />
    </PlainSection>
  )
}

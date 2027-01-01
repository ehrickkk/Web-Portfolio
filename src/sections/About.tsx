import { site } from '../content'
import { PlainSection } from '../ui/Plain'
import { plain } from '../ui/plainStyles'

/** Plain until step 3. */
export function About() {
  const { heading, intro, steps, study } = site.about
  return (
    <PlainSection id="about" heading={heading}>
      <p className={plain.text}>{intro}</p>
      <ul className={plain.list}>
        {steps.map((s) => (
          <li key={s.word}>
            <h3 className={plain.name}>{s.word}</h3>
            <p>{s.text}</p>
          </li>
        ))}
      </ul>
      <p className={plain.text}>{study.join('. ')}.</p>
    </PlainSection>
  )
}

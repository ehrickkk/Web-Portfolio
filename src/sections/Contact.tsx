import { site } from '../content'
import { Go } from '../ui/Go'
import { PlainSection } from '../ui/Plain'
import { plain } from '../ui/plainStyles'

/** Plain until step 8. */
export function Contact() {
  return (
    <PlainSection id="contact" heading={site.contact.heading}>
      <p className={plain.links}>
        <a href={`mailto:${site.email}`}>{site.email}</a>
      </p>
      <p className={plain.text}>{site.openTo}.</p>
      <p>{site.reply}</p>
      <ul className={plain.links}>
        {site.links.map((l) => (
          <li key={l.name}>
            <Go to={l.url}>{l.name}</Go>
          </li>
        ))}
      </ul>
    </PlainSection>
  )
}

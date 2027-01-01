import { Link } from 'react-router-dom'
import { site } from '../content'
import { Go } from './Go'
import { Mark } from './Mark'
import css from './Menu.module.css'

export function Menu({ className = '' }: { className?: string }) {
  return (
    <header className={`${css.menu} ${className}`}>
      <Link to="/" aria-label={site.start}>
        <Mark width={58} />
      </Link>
      <nav aria-label={site.menuLabel}>
        {site.menu.map((m) => (
          <Go key={m.to} to={m.to}>
            {m.name}
          </Go>
        ))}
      </nav>
    </header>
  )
}

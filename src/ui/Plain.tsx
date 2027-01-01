import type { ReactNode } from 'react'
import { Menu } from './Menu'
import css from './Plain.module.css'

/** A quiet cream page with the menu. Used until a page gets its approved look. */
export function PlainPage({ children }: { children: ReactNode }) {
  return (
    <div className={css.page}>
      <Menu />
      <main className={css.main}>{children}</main>
    </div>
  )
}

export function PlainSection({ id, heading, children }: { id: string; heading: string; children: ReactNode }) {
  return (
    <section id={id} className={css.section} aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`} className={css.heading}>
        {heading}
      </h2>
      {children}
    </section>
  )
}

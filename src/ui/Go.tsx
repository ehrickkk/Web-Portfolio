import type { AnchorHTMLAttributes } from 'react'
import { Link } from 'react-router-dom'

/** One link for every kind of address: a page of this site, a file, or another website. */
export function Go({ to, ...rest }: { to: string } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>) {
  const file = /^\/[^?#]*\.[a-z0-9]{2,5}([?#]|$)/i.test(to)
  if (to.startsWith('#') || (to.startsWith('/') && !file)) return <Link to={to} {...rest} />
  const away = to.startsWith('https://')
  return <a href={to} {...(away ? { target: '_blank', rel: 'noopener noreferrer' } : {})} {...rest} />
}

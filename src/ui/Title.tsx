import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { headOf } from '../head'

/** Keeps the browser tab right when the page changes without loading again. */
export function Title() {
  const { pathname } = useLocation()
  useEffect(() => {
    const { title, description, url } = headOf(pathname)
    document.title = title
    document.querySelector('meta[name="description"]')?.setAttribute('content', description)
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', url)
  }, [pathname])
  return null
}

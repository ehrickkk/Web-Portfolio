import { useEffect, useLayoutEffect } from 'react'

/** Runs before the browser paints. Nothing is measured while the page is built, and React warns about layout effects there. */
export const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

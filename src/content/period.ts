const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** `2025` stays `2025`, `2026-07` becomes `Jul 2026`. */
function written(date: string): string {
  const [year, month] = date.split('-')
  return month ? `${MONTHS[Number(month) - 1]} ${year}` : year
}

/** "2025 to 2026", "Jul 2026 to now", or one date if it starts and ends at the same time. */
export function period({ from, to }: { from: string; to?: string }): string {
  if (from === to) return written(from)
  return `${written(from)} to ${to ? written(to) : 'now'}`
}

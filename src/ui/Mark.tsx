/** The exact EL mark (logo/EL.svg). Never redraw it. */
export function Mark({ width }: { width: number }) {
  return (
    <svg viewBox="0 4 63 34" width={width} aria-hidden="true">
      <path
        fill="currentColor"
        d="M0 4h33l-4 8H0zm0 13h26l-4 8H0zm0 13h19l-4 8H0zM38 4h10L35 30h28l-4 8H21z"
      />
    </svg>
  )
}

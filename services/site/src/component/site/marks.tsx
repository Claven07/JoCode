
/**
 * The JoCode wordmark remains in the existing wordmark frame.
 */
export function Wordmark(_props: {
  hatch?: number
  nodes?: boolean
  entrance?: "draw" | "hatch only" | "off"
  speed?: number
  play?: boolean
  /** Kept for callers that still carry the legacy wordmark settings shape. */
  onOrder?: (reordered: boolean) => void
}) {
  return (
    <svg viewBox="0 0 234 42" preserveAspectRatio="xMinYMin meet" data-slot="face" role="img" aria-label="JoCode">
      <text x="0" y="34" fill="currentColor" font-family="var(--font-mono)" font-size="36" font-weight="700">
        JoCode
      </text>
    </svg>
  )
}

export function LogoIcon() {
  return (
    <svg data-slot="icon" width="24" height="30" viewBox="0 0 240 300" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="JoCode">
      <text x="28" y="247" fill="currentColor" font-family="var(--font-mono)" font-size="260" font-weight="700">J</text>
    </svg>
  )
}

export function Logo() {
  return (
    <svg width="117" height="21" viewBox="0 0 234 42" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="JoCode">
      <text x="0" y="34" fill="currentColor" font-family="var(--font-mono)" font-size="36" font-weight="700">
        JoCode
      </text>
    </svg>
  )
}

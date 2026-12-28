// JoCode's mark and wordmark, copied from packages/ui/src/assets/favicon/favicon-v3.svg and
// .github/assets/jocode-logo-dark.svg.

export function Mark(props: { class?: string }) {
  return (
    <svg viewBox="0 0 512 512" class={props.class} aria-hidden="true">
      <rect width="512" height="512" rx="96" fill="#111317" />
      <path d="M192 224H320V352H192V224Z" fill="#5C6B7F" />
      <path d="M192 96H384V416H128V288H192V352H320V160H192V96Z" fill="#F8FAFC" />
    </svg>
  )
}

export function Wordmark(props: { class?: string }) {
  return (
    <svg viewBox="0 0 174 42" class={props.class} role="img" aria-label="JoCode">
      <path
        fill="#4B4646"
        d="M18 30H6V18h12ZM48 30H36V18h12ZM84 30H66V18h18ZM108 30H96V18h12ZM138 30h-12V18h12ZM174 24v6h-18v-6Z"
      />
      <path fill="#B7B1B1" d="M6 0h18v36H0V24h6v6h12V6H6V0ZM48 12H36v18h12ZM54 36H30V6h24Z" />
      <path
        fill="#F1ECEC"
        d="M84 6H66v24h18v6H60V0h24ZM108 12H96v18h12Zm6 24H90V6h24ZM138 12h-12v18h12Zm6 24h-24V6h18V0h6ZM156 12v6h12v-6Zm18 12h-18v6h18v6h-24V6h24Z"
      />
    </svg>
  )
}

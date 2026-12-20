import "./product-lockup.css"
import "@jocode/nav-menus/nav-menus.css"

/**
 * The Data lockup: its mark links to the site's home and DATA links to the Data home. Shared lockup styles come from
 * packages/nav-menus.
 */
export function ProductLockup(props: {
  href: string
  nameLabel: string
  homeLabel: string
  link: (path: string) => string
}) {
  return (
    <div data-component="product-lockup" data-nav-lockup>
      <a
        data-nav-logo
        href={props.link("/")}
        aria-label={props.homeLabel}
        title={props.homeLabel}
      >
        <svg viewBox="0 0 240 300" fill="none" aria-hidden="true">
          <path data-part="inner" d="M180 240H60V120H180V240Z" />
          <path data-part="code" d="M180 60H60V240H180V60ZM240 300H0V0H240V300Z" />
        </svg>
      </a>
      <a data-nav-name href={props.href} aria-label={props.nameLabel}>
        Data
      </a>
    </div>
  )
}

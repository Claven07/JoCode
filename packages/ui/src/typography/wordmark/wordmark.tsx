import { createUniqueId, type ComponentProps } from "solid-js"

export function Wordmark(
  props: Pick<ComponentProps<"svg">, "class"> & { fade?: boolean; muted?: boolean; outline?: boolean },
) {
  const mask = createUniqueId()
  const maskGradient = createUniqueId()

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 522 126"
      fill="none"
      classList={{
        [props.class ?? ""]: !!props.class,
        "overflow-visible [&_path]:[vector-effect:non-scaling-stroke]": props.outline,
      }}
    >
      <g opacity={props.muted === false ? 1 : 0.6} class="[[data-color-scheme=dark]_&]:opacity-100">
        <g mask={props.fade === false ? undefined : `url(#${mask})`}>
          <g
            opacity={props.muted === false ? 1 : 0.16 * 0.7}
            fill={props.outline ? "none" : "currentColor"}
            stroke={props.outline ? "currentColor" : undefined}
            stroke-width={props.outline ? 1 : undefined}
          >
            <path pathLength={props.outline ? 1 : undefined} d="M18 0H72V108H0V72H18V90H54V18H18V0Z" />
            <path pathLength={props.outline ? 1 : undefined} d="M144 36H108V90H144V36ZM162 108H90V18H162V108Z" />
            <path pathLength={props.outline ? 1 : undefined} d="M252 18H198V90H252V108H180V0H252V18Z" />
            <path pathLength={props.outline ? 1 : undefined} d="M324 36H288V90H324V36ZM342 108H270V18H342V108Z" />
            <path pathLength={props.outline ? 1 : undefined} d="M414 36H378V90H414V36ZM432 108H360V18H414V0H432V108Z" />
            <path
              pathLength={props.outline ? 1 : undefined}
              d="M468 36V54H504V36H468ZM522 72H468V90H522V108H450V18H522V72Z"
            />
          </g>
        </g>
      </g>
      <defs>
        <mask id={mask} style="mask-type:alpha" maskUnits="userSpaceOnUse" x="0" y="0" width="522" height="126">
          <rect width="522" height="126" fill={`url(#${maskGradient})`} />
        </mask>
        <linearGradient id={maskGradient} x1="261" y1="63" x2="261" y2="126" gradientUnits="userSpaceOnUse">
          <stop stop-color="white" stop-opacity="0.7" />
          <stop offset="1" stop-color="white" stop-opacity="0" />
        </linearGradient>
      </defs>
    </svg>
  )
}

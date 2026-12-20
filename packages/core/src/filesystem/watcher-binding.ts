import { createRequire } from "node:module"
import { Global } from "@jocode/util/global"

declare const JOCODE_LIBC: string | undefined

// Lazy: on workerd import.meta.url is undefined and the watcher is never
// loaded, so createRequire must not run at module scope.
export default function load() {
  const require = createRequire(import.meta.url)
  const libc = typeof JOCODE_LIBC === "undefined" ? undefined : JOCODE_LIBC
  return require(
    Global.env("PARCEL_WATCHER_PATH") ??
      `@parcel/watcher-${process.platform}-${process.arch}${process.platform === "linux" ? `-${libc || "glibc"}` : ""}`,
  )
}

import type { DownloadPlatform } from "~/routes/download/types"
import type { Key } from "~/i18n"
import { detectPlatform, requestPlatform } from "~/lib/platform"
import { desktopBuild, desktopDownload, desktopOS, type OS } from "~/lib/desktop-build"

export { desktopOS, getDownloadHref, type OS } from "~/lib/desktop-build"

/** The desktop OS once mounted (detectPlatform); null for phones, tablets and unknown systems. */
export function detectOS(): OS {
  if (typeof navigator === "undefined") return null
  return desktopOS(detectPlatform())
}

/** The desktop OS for the first render (requestPlatform), so the server and hydration agree. */
export function requestOS(): OS {
  return desktopOS(requestPlatform())
}

export function getDownloadPlatform(os: OS): DownloadPlatform {
  switch (os) {
    case "macOS":
      return "darwin-aarch64-dmg"
    case "Windows":
      return "windows-x64-nsis"
    case "Linux":
      return "linux-x64-deb"
    default:
      return "darwin-aarch64-dmg"
  }
}

/** The exact desktop build for this computer, when the browser can tell (desktop-build.ts). */
export const detectDesktopBuild = () => desktopBuild(detectOS())

/** The build a Download button starts (desktop-build.ts). */
export const detectDesktopDownload = () => desktopDownload(detectOS())

/** The desktop builds, in order. */
export const desktopBuilds: readonly { platform: "macOS" | "Windows" | "Linux"; label: Key; id: DownloadPlatform }[] = []

export { desktopInstall } from "~/lib/install-commands"

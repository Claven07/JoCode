// JoCode release packages and installation registries are not configured. The source checkout is
// the only verified way to obtain this repository; it does not install a built CLI or desktop app.

/** The source checkout shown anywhere the site previously offered a release installer. */
export const installs = [
  { id: "source", name: "Source", command: "git clone https://github.com/Claven07/JoCode.git" },
] as const

/** The docs intro has only the verified source checkout. */
export const docsInstalls = [{ label: "source", code: installs[0].command }] as const

/** The SDK package is in the source tree; a registry install has not been verified. */
export const sdkInstalls: readonly { id: string; command: string }[] = []

/** Desktop release artifacts are not published; direct visitors to the source checkout. */
export const desktopInstall = { id: "source", command: installs[0].command }

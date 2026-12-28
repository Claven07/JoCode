import path from "node:path"

export type Channel = "local" | "dev" | "beta" | "prod"

const appNames: Record<Channel, string> = {
  local: "JoCode Dev",
  dev: "JoCode Dev",
  beta: "JoCode Beta",
  prod: "JoCode",
}

// Keep the registered OS IDs so installed JoCode builds retain their shortcuts and notifications.
const appIDs: Record<Channel, string> = {
  local: "ai.opencode.desktop.dev",
  dev: "ai.opencode.desktop.dev",
  beta: "ai.opencode.desktop.beta",
  prod: "ai.opencode.desktop",
}

// JoCode's profile folder under appData. It is not the ID above, which OpenCode Desktop also uses: that folder holds
// its settings, saved servers and passwords.
const profiles: Record<Channel, string> = {
  local: "ai.jocode.desktop.dev",
  dev: "ai.jocode.desktop.dev",
  beta: "ai.jocode.desktop.beta",
  prod: "ai.jocode.desktop",
}

// Unpackaged dev runs keep the dev profile directory (`appID`), but use a separate Windows
// AppUserModelID: Electron writes a Start Menu `Electron.lnk` with the active AUMID on the first
// toast, which would otherwise shadow the installed JoCode Dev shortcut and route its toast
// clicks to bare `electron.exe`.
const LOCAL_APP_USER_MODEL_ID = "ai.opencode.desktop.local"

export function resolveIdentity(channel: Channel, packaged: boolean) {
  return {
    appName: packaged ? appNames[channel] : "JoCode Dev",
    appID: packaged ? appIDs[channel] : "ai.opencode.desktop.dev",
    appUserModelID: packaged ? appIDs[channel] : LOCAL_APP_USER_MODEL_ID,
    profile: packaged ? profiles[channel] : profiles.dev,
  }
}

export function isCollidingDevShortcut(
  shortcut: { readonly appUserModelId?: string; readonly target: string },
  appUserModelID: string,
  execPath: string,
) {
  if (!shortcut.appUserModelId) return false

  if (shortcut.appUserModelId.toLowerCase() !== appUserModelID.toLowerCase()) return false

  return path.win32.normalize(shortcut.target).toLowerCase() !== path.win32.normalize(execPath).toLowerCase()
}

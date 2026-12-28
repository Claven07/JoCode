import { expect, test } from "bun:test"
import { isCollidingDevShortcut, resolveIdentity } from "./identity"

test.each([
  {
    channel: "dev",
    packaged: true,
    appName: "JoCode Dev",
    appID: "ai.opencode.desktop.dev",
    appUserModelID: "ai.opencode.desktop.dev",
    profile: "ai.jocode.desktop.dev",
  },
  {
    channel: "beta",
    packaged: true,
    appName: "JoCode Beta",
    appID: "ai.opencode.desktop.beta",
    appUserModelID: "ai.opencode.desktop.beta",
    profile: "ai.jocode.desktop.beta",
  },
  {
    channel: "prod",
    packaged: true,
    appName: "JoCode",
    appID: "ai.opencode.desktop",
    appUserModelID: "ai.opencode.desktop",
    profile: "ai.jocode.desktop",
  },
  {
    channel: "local",
    packaged: false,
    appName: "JoCode Dev",
    appID: "ai.opencode.desktop.dev",
    appUserModelID: "ai.opencode.desktop.local",
    profile: "ai.jocode.desktop.dev",
  },
  {
    channel: "dev",
    packaged: false,
    appName: "JoCode Dev",
    appID: "ai.opencode.desktop.dev",
    appUserModelID: "ai.opencode.desktop.local",
    profile: "ai.jocode.desktop.dev",
  },
] as const)(
  "identity for $channel (packaged=$packaged) keeps its own profile folder and isolates the unpackaged AUMID",
  ({ channel, packaged, appName, appID, appUserModelID, profile }) => {
    expect(resolveIdentity(channel, packaged)).toEqual({ appName, appID, appUserModelID, profile })
    // OpenCode Desktop keeps its settings and saved servers under the OS ID.
    expect(profile).not.toBe(appID)
  },
)

const installedExe = "C:\\Users\\user\\AppData\\Local\\Programs\\ai.opencode.desktop.dev\\JoCode Dev.exe"

const devElectron = "D:\\repo\\node_modules\\electron\\dist\\electron.exe"

test.each([
  {
    name: "unpackaged Electron.lnk claiming the installed dev AUMID",
    shortcut: { appUserModelId: "ai.opencode.desktop.dev", target: devElectron },
    expected: true,
  },
  {
    name: "case-insensitive AUMID match",
    shortcut: { appUserModelId: "AI.OpenCode.Desktop.Dev", target: devElectron },
    expected: true,
  },
  {
    name: "unpackaged Electron.lnk with the isolated local AUMID",
    shortcut: { appUserModelId: "ai.opencode.desktop.local", target: devElectron },
    expected: false,
  },
  {
    name: "unrelated app shortcut",
    shortcut: { appUserModelId: "com.example.other", target: devElectron },
    expected: false,
  },
  {
    name: "shortcut without an AUMID",
    shortcut: { target: devElectron },
    expected: false,
  },
  {
    name: "shortcut targeting the installed executable itself",
    shortcut: { appUserModelId: "ai.opencode.desktop.dev", target: installedExe.toLowerCase() },
    expected: false,
  },
])("isCollidingDevShortcut returns $expected for $name", ({ shortcut, expected }) => {
  expect(isCollidingDevShortcut(shortcut, "ai.opencode.desktop.dev", installedExe)).toBe(expected)
})

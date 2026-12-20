export function getLastActiveUrl(windowID: string) {
  if (typeof localStorage !== "object") return "/"

  try {
    const key = windowLastActiveUrlKey(windowID)
    const value = localStorage.getItem(key)
    if (value !== null) return acceptedLastActiveUrl(value)
    const legacy = localStorage.getItem(legacyWindowLastActiveUrlKey(windowID))
    if (legacy !== null) localStorage.setItem(key, legacy)
    return acceptedLastActiveUrl(legacy)
  } catch {
    return "/"
  }
}

export function setLastActiveUrl(windowID: string, value: string) {
  if (typeof localStorage !== "object") return

  try {
    localStorage.setItem(windowLastActiveUrlKey(windowID), value)
  } catch {}
}

export function acceptedLastActiveUrl(value: string | null | undefined) {
  if (value === "/") return value
  const path = value?.split(/[?#]/, 1)[0]

  if (path === "/settings") return value ?? "/"

  if (path === "/new-session") return value ?? "/"

  if (/^\/server\/[^/]+\/session\/[^/]+$/.test(path ?? "")) return value ?? "/"

  return "/"
}

function windowLastActiveUrlKey(windowID: string) {
  return `jocode.desktop.window.${windowID}.last-active-url`
}

function legacyWindowLastActiveUrlKey(windowID: string) {
  return `opencode.desktop.window.${windowID}.last-active-url`
}

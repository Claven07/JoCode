import { useParams } from "@solidjs/router"
import { createMemo } from "solid-js"
import { useLayout } from "@/shell/state/layout"
import { SessionRouteKey, SessionStateKey } from "@/runtime/server/scope"
import { useWorkspaceLocation } from "@/workspaces/location"
import { useServerSDK } from "@/runtime/server/client"
import { useData } from "@/runtime/server/current"
import { base64Encode } from "@jocode/util/encode"
import { ServerConnection } from "@/runtime/server/registry"
import { tabKey, useTabs } from "@/shell/tabs/tabs"

const useSessionKey = () => {
  const params = useParams()
  const sdk = useWorkspaceLocation()
  const serverSDK = useServerSDK()
  const scope = createMemo(() => serverSDK.scope)
  const directory = createMemo(() => base64Encode(sdk().directory))
  const workspaceKey = createMemo(() => SessionStateKey.from(scope(), SessionRouteKey.fromRoute(directory())))
  const sessionKey = createMemo(() => SessionStateKey.from(scope(), SessionRouteKey.fromRoute(directory(), params.id)))

  return { params, sessionKey, workspaceKey }
}

export const useSessionLayout = () => {
  const layout = useLayout()
  const tabs = useTabs()
  const { params, sessionKey, workspaceKey } = useSessionKey()
  const serverSDK = useServerSDK()
  const data = useData()
  const location = useWorkspaceLocation()
  const rootSessionID = createMemo(() => (params.id ? (data.session.root(params.id) ?? params.id) : undefined))

  const currentTab = createMemo(() => {
    const sessionID = rootSessionID()
    if (!sessionID) return

    return tabs.sessionTab(ServerConnection.key(serverSDK.server), sessionID)
  })

  const panelKey = createMemo(() => {
    const tab = currentTab()
    const sessionID = tab?.type === "session" ? tab.sessionId : rootSessionID()

    return SessionStateKey.from(
      serverSDK.scope,
      SessionRouteKey.fromRoute(base64Encode(location().directory), sessionID),
    )
  })

  const regions = {
    sideOpened: () => tabs.region(currentTab(), "side"),
    setSideOpened: (opened: boolean) => tabs.setRegion(currentTab(), "side", opened),
    // The bottom pane shows whenever it holds tabs until the user hides it.
    bottomOpened: () => tabs.region(currentTab(), "bottom", true),
    setBottomOpened: (opened: boolean) => tabs.setRegion(currentTab(), "bottom", opened),
    sessionWidth: () => tabs.regionSize(currentTab(), "sessionWidth"),
    setSessionWidth: (width: number) => tabs.setRegionSize(currentTab(), "sessionWidth", width),
    bottomHeight: () => tabs.regionSize(currentTab(), "bottomHeight"),
    setBottomHeight: (height: number) => tabs.setRegionSize(currentTab(), "bottomHeight", height),
    splitRatio: () => tabs.regionSize(currentTab(), "splitRatio"),
    setSplitRatio: (ratio: number) => tabs.setRegionSize(currentTab(), "splitRatio", ratio),
  }

  return {
    params,
    sessionKey,
    workspaceKey,
    tabKey: createMemo(() => {
      const tab = currentTab()

      return tab && tabKey(tab)
    }),
    // A child session shows its root session's panels, so both keep one strip.
    tabs: createMemo(() => layout.tabs(panelKey)),
    view: createMemo(() => layout.view(sessionKey, regions)),
  }
}

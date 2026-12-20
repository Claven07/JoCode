import type { JoCodeEvent } from "@jocode/client"
import { useClient } from "./client"

type EventMetadata = {
  directory: string | undefined
}
type JoCodeEventMap = { [Type in JoCodeEvent["type"]]: Extract<JoCodeEvent, { type: Type }> }

export function useEvent() {
  const client = useClient()

  function subscribe(handler: (event: JoCodeEvent, metadata: EventMetadata) => void) {
    return client.event.listen(({ details }) => {
      if (details.type === "server.connected") return
      handler(details, { directory: details.location?.directory })
    })
  }

  function on<T extends JoCodeEvent["type"]>(
    type: T,
    handler: (event: JoCodeEventMap[T], metadata: EventMetadata) => void,
  ) {
    return client.event.on(type, (event) => {
      handler(event, { directory: event.location?.directory })
    })
  }

  return {
    subscribe,
    on,
  }
}

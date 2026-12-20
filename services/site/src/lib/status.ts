import { query } from "@solidjs/router"

export type ServiceStatus = "operational" | "degraded" | "outage" | "unknown"

export const status = query(async () => {
  "use server"
  return undefined
}, "status")

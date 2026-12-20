import { redirect } from "@solidjs/router"
import { config } from "~/config"

export async function GET() {
  if (!config.social.discord) return new Response("JoCode has not published a community invite.", { status: 404 })
  return redirect(config.social.discord)
}

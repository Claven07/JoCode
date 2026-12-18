import { afterEach, describe, expect, mock, spyOn, test } from "bun:test"
import { OpenCode, type LocationGetOutput, type ModelRef, type SessionInfo } from "@opencode/client/promise"
import { resolveSessionTarget } from "../src/session-target"

function location(directory: string): LocationGetOutput {
  return { directory, project: { id: "project", directory, canonical: directory } }
}

function session(id: string, directory: string, model?: ModelRef): SessionInfo {
  return {
    id,
    projectID: "project",
    title: id,
    location: { directory },
    model,
    cost: 0,
    tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
    time: { created: 1, updated: 2 },
  }
}

const prepare = async (input: { model: ModelRef | undefined; agent: string | undefined }) => ({
  model: input.model,
  agent: input.agent,
})

afterEach(() => mock.restore())

describe("CLI session continuation & recovery", () => {
  test("continues latest matching non-archived session with --continue and forks cleanly with --fork", async () => {
    const client = OpenCode.make({ baseUrl: "https://opencode.test" })
    const latest = session("ses_latest", "/workspace/app", { providerID: "test", id: "model-a" })
    const forked = session("ses_forked", "/workspace/app", { providerID: "test", id: "model-a" })
    spyOn(client.location, "get").mockResolvedValue(location("/workspace/app"))
    const list = spyOn(client.session, "list").mockResolvedValue({ data: [latest], cursor: {} })
    const fork = spyOn(client.session, "fork").mockResolvedValue(forked)

    const continued = await resolveSessionTarget({
      client,
      location: { directory: "/workspace/app" },
      continue: true,
      prepare,
    })
    expect(continued.session.id).toBe("ses_latest")
    expect(continued.resume).toBe(true)
    expect(list).toHaveBeenCalledWith(expect.objectContaining({ directory: "/workspace/app", archived: false, parentID: null }))

    const forkedTarget = await resolveSessionTarget({
      client,
      location: { directory: "/workspace/app" },
      continue: true,
      fork: true,
      prepare,
    })
    expect(fork).toHaveBeenCalledWith({ sessionID: "ses_latest" })
    expect(forkedTarget.session.id).toBe("ses_forked")
    expect(forkedTarget.resume).toBe(true)
  })

  test("falls back cleanly to creating a new session when --continue finds no existing session", async () => {
    const client = OpenCode.make({ baseUrl: "https://opencode.test" })
    spyOn(client.location, "get").mockResolvedValue(location("/workspace/empty"))
    spyOn(client.session, "list").mockResolvedValue({ data: [], cursor: {} })
    const create = spyOn(client.session, "create").mockResolvedValue(session("ses_new", "/workspace/empty"))

    const target = await resolveSessionTarget({
      client,
      location: { directory: "/workspace/empty" },
      continue: true,
      prepare,
    })
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ location: { directory: "/workspace/empty" } }))
    expect(target.session.id).toBe("ses_new")
    expect(target.resume).toBe(false)
  })

  test("surfaces Location unavailable error when resuming a session whose project directory is missing", async () => {
    const client = OpenCode.make({ baseUrl: "https://opencode.test" })
    const missing = session("ses_missing_dir", "/nonexistent/moved-project")
    spyOn(client.session, "get").mockResolvedValue(missing)
    spyOn(client.location, "get").mockRejectedValue(new Error("Location not found: /nonexistent/moved-project"))

    await expect(resolveSessionTarget({ client, session: missing.id, prepare })).rejects.toThrow(
      "Location not found: /nonexistent/moved-project",
    )
  })
})

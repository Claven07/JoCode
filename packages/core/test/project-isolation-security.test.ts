import fs from "node:fs/promises"
import path from "node:path"
import { describe, expect } from "bun:test"
import { Effect, Layer } from "effect"
import { Agent } from "@opencode/core/agent"
import { Bus } from "@opencode/core/bus"
import { Config } from "@opencode/core/config"
import { Database } from "@opencode/core/database/database"
import { AppNodeBuilder } from "@opencode/core/effect/app-node-builder"
import { Environment, makeMemoryDriver } from "@opencode/core/environment/index"
import { Environments } from "@opencode/core/environments"
import { FileAccess } from "@opencode/core/file-access"
import { FileMutation } from "@opencode/core/file-mutation"
import { FileSystem } from "@opencode/core/filesystem"
import { FileWrite } from "@opencode/core/file-write"
import { Flag } from "@opencode/core/flag"
import { Formatter } from "@opencode/core/formatter"
import { Image } from "@opencode/core/image"
import { InstructionDiscovery } from "@opencode/core/instruction-discovery"
import { Job } from "@opencode/core/job"
import { Location } from "@opencode/core/location"
import { LocationServiceMap } from "@opencode/core/location-service-map"
import { Machines } from "@opencode/core/machine/machines"
import { Permission } from "@opencode/core/permission"
import { PersistentPty } from "@opencode/core/persistent-pty"
import { PluginHooks } from "@opencode/core/plugin/hooks"
import { Project } from "@opencode/core/project"
import { ProjectTable } from "@opencode/core/project/sql"
import { Ripgrep } from "@opencode/core/ripgrep"
import { RipgrepBinary } from "@opencode/core/ripgrep/binary"
import { AbsolutePath, RelativePath } from "@opencode/core/schema"
import { Session } from "@opencode/core/session"
import { SessionCwd } from "@opencode/core/session/cwd"
import { SessionExecution } from "@opencode/core/session/execution"
import { SessionInstructions } from "@opencode/core/session/instructions"
import { SessionProjector } from "@opencode/core/session/projector"
import { SessionStore } from "@opencode/core/session/store"
import { SessionTable } from "@opencode/core/session/sql"
import { Shell } from "@opencode/core/shell"
import { ShellSelect } from "@opencode/core/shell/select"
import { Skill } from "@opencode/core/skill"
import { Tool } from "@opencode/core/tool"
import { EditTool } from "@opencode/core/tool/plugin/edit"
import { GlobTool } from "@opencode/core/tool/plugin/glob"
import { GrepTool } from "@opencode/core/tool/plugin/grep"
import { PatchTool } from "@opencode/core/tool/plugin/patch"
import { ReadTool } from "@opencode/core/tool/plugin/read"
import { ShellTool } from "@opencode/core/tool/plugin/shell"
import { WriteTool } from "@opencode/core/tool/plugin/write"
import { makeLocationNode } from "@opencode/util/effect/app-node"
import { LayerNode } from "@opencode/util/effect/layer-node"
import { Global } from "@opencode/util/global"
import { tempGlobalLayer } from "./fixture/global"
import { location } from "./fixture/location"
import { promptLocationNode } from "./fixture/prompt-location"
import { disabledPersistentPtyLayer } from "./fixture/persistent-pty"
import { tmpdirScoped, withTempDir } from "./fixture/tmpdir"
import { it } from "./lib/effect"
import { permissionLayer } from "./lib/permission"
import { globalProjectNode } from "./lib/project"
import { executeTool, registerToolPlugin, toolIdentity } from "./lib/tool"

const sessionID = Session.ID.make("ses_project_isolation_sec")

const isolationToolsNode = makeLocationNode({
  name: "test/project-isolation-tools",
  layer: Layer.effectDiscard(
    Effect.all(
      [
        registerToolPlugin(ReadTool.Plugin),
        registerToolPlugin(WriteTool.Plugin),
        registerToolPlugin(EditTool.Plugin),
        registerToolPlugin(PatchTool.Plugin),
        registerToolPlugin(GlobTool.Plugin),
        registerToolPlugin(GrepTool.Plugin),
        registerToolPlugin(ShellTool.Plugin),
      ],
      { discard: true },
    ),
  ),
  deps: [
    Agent.node,
    Bus.node,
    Config.node,
    Environment.node,
    FileAccess.node,
    FileMutation.node,
    FileWrite.node,
    Flag.node,
    Formatter.node,
    Image.node,
    InstructionDiscovery.node,
    Job.node,
    Location.node,
    Permission.node,
    PersistentPty.node,
    Ripgrep.node,
    RipgrepBinary.node,
    Session.node,
    SessionInstructions.node,
    Shell.node,
    Shell.daemonNode,
    ShellSelect.node,
    Skill.node,
    Tool.node,
  ],
})

const buildToolLayer = (
  activeDirectory: string,
  options: {
    projectDirectory?: string
    permissionOverride?: Layer.Layer<Permission.Service>
  } = {},
) =>
  AppNodeBuilder.build(
    LayerNode.group([
      Agent.node,
      Bus.node,
      Database.node,
      Permission.node,
      Tool.node,
      isolationToolsNode,
      Environment.node,
      Environments.node,
      FileAccess.node,
      FileMutation.node,
      FileWrite.node,
      Flag.node,
      Formatter.node,
      Location.node,
      Machines.node,
      PluginHooks.node,
      ShellSelect.node,
    ]),
    [
      Location.node.replace(
        Layer.succeed(
          Location.Service,
          Location.Service.of(
            location(
              { directory: AbsolutePath.make(activeDirectory) },
              {
                projectDirectory: AbsolutePath.make(options.projectDirectory ?? activeDirectory),
              },
            ),
          ),
        ),
      ),
      ...(options.permissionOverride ? [Permission.node.replace(options.permissionOverride)] : []),
      PersistentPty.node.replace(disabledPersistentPtyLayer),
      Session.node.replace(
        Layer.mock(Session.Service, {
          revert: {
            stage: () => Effect.die("unused"),
            clear: () => Effect.die("unused"),
            commit: () => Effect.die("unused"),
          },
        }),
      ),
      Config.node.replace(Config.testLayer()),
      Global.node.replace(tempGlobalLayer),
    ],
  )

const callTool = (name: string, input: unknown, id = `call-${name}`) => ({
  sessionID,
  ...toolIdentity,
  call: { type: "tool-call" as const, id, name, input },
})

const seedRealPermissionSession = (
  directory: string,
  agentPermissions: Permission.Ruleset,
  sessionPermissions: Permission.Ruleset = [],
) =>
  Effect.gen(function* () {
    const database = yield* Database.Service
    yield* database.db
      .insert(ProjectTable)
      .values({ id: Project.ID.global, worktree: AbsolutePath.make(directory), sandboxes: [] })
      .onConflictDoNothing()
      .run()
      .pipe(Effect.orDie)
    yield* database.db
      .insert(SessionTable)
      .values({
        id: sessionID,
        project_id: Project.ID.global,
        directory,
        slug: "isolation-test",
        version: "test",
        agent: toolIdentity.agent,
        permission: sessionPermissions,
      })
      .run()
      .pipe(Effect.orDie)
    const agents = yield* Agent.Service
    yield* agents.transform((editor) =>
      editor.update(toolIdentity.agent, (agent) => {
        agent.permissions = [...agentPermissions]
      }),
    )
  })

describe("Project isolation & permission security", () => {
  it.live("rejects NUL bytes and Windows drive-relative paths in FileAccess", () =>
    withTempDir((tmp) =>
      Effect.gen(function* () {
        const winDriver = Environment.make(Environment.localID, makeMemoryDriver(), { path: path.win32 })
        const accessLayer = AppNodeBuilder.build(LayerNode.group([FileAccess.node, Location.node]), [
          Location.node.replace(
            Layer.succeed(
              Location.Service,
              Location.Service.of(location({ directory: AbsolutePath.make("C:\\projects\\app") })),
            ),
          ),
          Environment.node.replace(Layer.succeed(Environment.Service, winDriver)),
          Permission.node.replace(permissionLayer()),
        ])

        yield* Effect.gen(function* () {
          const access = yield* FileAccess.Service

          const nulErr = yield* access.resolve({ path: "notes\0.txt" }).pipe(Effect.flip)
          expect(nulErr).toBeInstanceOf(Environment.Failed)

          for (const driveRelative of ["D:secret.txt", "C:../escape.txt", "D:"]) {
            const err = yield* access.resolve({ path: driveRelative }).pipe(Effect.flip)
            expect(err).toBeInstanceOf(Environment.Failed)
          }

          const internal = yield* access.resolve({ path: "src/../README.md" })
          expect(internal.externalDirectory).toBeUndefined()
          expect(internal.resource).toBe("README.md")

          const outside = yield* access.resolve({ path: "../outside/secret.txt" })
          expect(outside.externalDirectory).toBeDefined()
        }).pipe(Effect.provide(accessLayer))
      }),
    ),
  )

  it.live("enforces relative scoping, .. traversal boundaries, external_directory denial, and shell cwd", () =>
    Effect.gen(function* () {
      const root = yield* tmpdirScoped("jocode-isolation-root-")
      const projectA = path.join(root.path, "project-a")
      const projectB = path.join(root.path, "project-b")
      yield* Effect.promise(async () => {
        await fs.mkdir(path.join(projectA, "src"), { recursive: true })
        await fs.mkdir(projectB, { recursive: true })
        await fs.writeFile(path.join(projectA, "README.md"), "alpha\n")
        await fs.writeFile(path.join(projectA, "src", "app.ts"), "export const x = 1\n")
        await fs.writeFile(path.join(projectB, "secret.txt"), "top-secret-token\n")
        await fs.writeFile(path.join(projectB, "delete-me.txt"), "keep-me\n")
      })

      const relativeToB = path.relative(projectA, projectB)
      const relativeSecret = path.join(relativeToB, "secret.txt")
      const relativeCreated = path.join(relativeToB, "created-via-traversal.txt")
      const relativeDelete = path.join(relativeToB, "delete-me.txt")
      const absoluteSecret = path.join(projectB, "secret.txt")

      yield* Effect.gen(function* () {
        yield* seedRealPermissionSession(projectA, [
          { action: "*", resource: "*", effect: "allow" },
          { action: "external_directory", resource: "*", effect: "deny" },
        ])
        const registry = yield* Tool.Service

        // 1. Internal relative paths operate inside project-a with zero external leakage
        const readInternal = yield* executeTool(registry, callTool("read", { path: "README.md" }, "read-in"))
        expect(readInternal.status).toBe("completed")

        const writeInternal = yield* executeTool(
          registry,
          callTool("write", { path: "src/created.txt", content: "inside-a\n" }, "write-in"),
        )
        expect(writeInternal.status).toBe("completed")
        expect(yield* Effect.promise(() => fs.readFile(path.join(projectA, "src", "created.txt"), "utf8"))).toBe(
          "inside-a\n",
        )

        const editInternal = yield* executeTool(
          registry,
          callTool(
            "edit",
            { path: "src/app.ts", oldString: "x = 1", newString: "x = 2" },
            "edit-in",
          ),
        )
        expect(editInternal.status).toBe("completed")

        const globInternal = yield* executeTool(registry, callTool("glob", { pattern: "*.md" }, "glob-in"))
        expect(globInternal.status).toBe("completed")

        const grepInternal = yield* executeTool(registry, callTool("grep", { pattern: "x = 2" }, "grep-in"))
        expect(grepInternal.status).toBe("completed")

        // 2. Shell subprocess inherits projectA as its working directory
        const shellIn = yield* executeTool(
          registry,
          callTool("shell", { command: 'node -e "process.stdout.write(process.cwd())"' }, "shell-in"),
        )
        expect(shellIn.status).toBe("completed")
        const shellOut = shellIn.content?.[0]?.type === "text" ? shellIn.content[0].text.trim() : ""
        expect(path.resolve(shellOut).toLowerCase()).toBe(path.resolve(projectA).toLowerCase())

        // 3. Relative `..` traversal AND explicit external absolute paths are blocked when external_directory is denied
        for (const [label, name, input] of [
          ["read traversal", "read", { path: relativeSecret }],
          ["read absolute", "read", { path: absoluteSecret }],
          ["write traversal", "write", { path: relativeCreated, content: "pwned" }],
          ["edit traversal", "edit", { path: relativeSecret, oldString: "top-secret-token", newString: "tampered" }],
          [
            "patch delete traversal",
            "patch",
            { patchText: `*** Begin Patch\n*** Delete File: ${relativeDelete}\n*** End Patch` },
          ],
          ["glob traversal", "glob", { path: relativeToB, pattern: "*" }],
          ["grep traversal", "grep", { path: relativeToB, pattern: "top-secret-token" }],
          ["shell cd traversal", "shell", { command: `cd "${relativeToB.replaceAll("\\", "/")}" && pwd` }],
        ] as const) {
          const res = yield* executeTool(registry, callTool(name, input, `deny-${label}`))
          expect(res.status).toBe("error")
          expect(res.error?.message).toContain("Permission denied: external_directory")
        }

        // Verify zero side effects in project-b after blocked traversal/external attempts
        expect(yield* Effect.promise(() => fs.readFile(path.join(projectB, "secret.txt"), "utf8"))).toBe(
          "top-secret-token\n",
        )
        expect(yield* Effect.promise(() => fs.readFile(path.join(projectB, "delete-me.txt"), "utf8"))).toBe("keep-me\n")
        expect(yield* Effect.promise(() => Bun.file(path.join(projectB, "created-via-traversal.txt")).exists())).toBe(false)

        // 4. Denying an internal action (edit) stops internal mutation consistently
        const agents = yield* Agent.Service
        yield* agents.transform((editor) =>
          editor.update(toolIdentity.agent, (agent) => {
            agent.permissions = [
              { action: "*", resource: "*", effect: "allow" },
              { action: "edit", resource: "*", effect: "deny" },
            ]
          }),
        )
        const deniedWrite = yield* executeTool(
          registry,
          callTool("write", { path: "README.md", content: "blocked" }, "deny-edit-action"),
        )
        expect(deniedWrite.status).toBe("error")
        expect(deniedWrite.error?.message).toContain("Permission denied: edit")
        expect(yield* Effect.promise(() => fs.readFile(path.join(projectA, "README.md"), "utf8"))).toBe("alpha\n")
      }).pipe(Effect.provide(buildToolLayer(projectA)))
    }),
  )

  it.live("requests external_directory approval before read/edit/glob/grep on allowed explicit external access", () =>
    Effect.gen(function* () {
      const root = yield* tmpdirScoped("jocode-explicit-external-")
      const projectA = path.join(root.path, "project-a")
      const projectB = path.join(root.path, "project-b")
      yield* Effect.promise(async () => {
        await fs.mkdir(projectA, { recursive: true })
        await fs.mkdir(projectB, { recursive: true })
        await fs.writeFile(path.join(projectA, "inside.txt"), "inside\n")
        await fs.writeFile(path.join(projectB, "outside.txt"), "outside\n")
      })

      const assertions: Permission.AssertInput[] = []
      const layer = buildToolLayer(projectA, {
        permissionOverride: permissionLayer({
          assert: (input) => Effect.sync(() => void assertions.push(input)),
        }),
      })

      yield* Effect.gen(function* () {
        const registry = yield* Tool.Service

        expect((yield* executeTool(registry, callTool("read", { path: path.join(projectA, "inside.txt") }, "abs-in"))).status).toBe(
          "completed",
        )
        expect(assertions.map((item) => item.action)).toEqual(["read"])

        assertions.length = 0
        expect(
          (yield* executeTool(registry, callTool("read", { path: path.join(projectB, "outside.txt") }, "abs-out"))).status,
        ).toBe("completed")
        expect(assertions.map((item) => item.action)).toEqual(["external_directory", "read"])
        expect(assertions[0]?.resources).toEqual([path.join(projectB, "*").replaceAll("\\", "/")])

        assertions.length = 0
        expect(
          (
            yield* executeTool(
              registry,
              callTool("glob", { path: path.join(projectB), pattern: "*.txt" }, "glob-out"),
            )
          ).status,
        ).toBe("completed")
        expect(assertions.map((item) => item.action)).toEqual(["external_directory", "glob"])
      }).pipe(Effect.provide(layer))
    }),
  )

  it.live("enforces FileSystem.Service realpath containment for symlinks and rejects .. escapes", () =>
    Effect.gen(function* () {
      const root = yield* tmpdirScoped("jocode-fs-symlink-")
      const project = path.join(root.path, "project")
      const outside = path.join(root.path, "outside")
      yield* Effect.promise(async () => {
        await fs.mkdir(project, { recursive: true })
        await fs.mkdir(outside, { recursive: true })
        await fs.writeFile(path.join(project, "in.txt"), "inside")
        await fs.writeFile(path.join(outside, "secret.txt"), "outside-secret")
        await fs.symlink(outside, path.join(project, "ext-dir-link"), "junction")
      })

      const fsLayer = LayerNode.compile(FileSystem.node, {
        replacements: [
          Location.node.replace(
            Layer.succeed(Location.Service, Location.Service.of(location({ directory: AbsolutePath.make(project) }))),
          ),
        ],
      })

      yield* Effect.gen(function* () {
        const service = yield* FileSystem.Service
        const traverse = yield* Effect.flip(service.read({ path: RelativePath.make("../outside/secret.txt") }))
        expect(traverse).toBeInstanceOf(FileSystem.NotFoundError)

        const viaSymlink = yield* Effect.flip(service.read({ path: RelativePath.make("ext-dir-link/secret.txt") }))
        expect(viaSymlink).toBeInstanceOf(FileSystem.NotFoundError)
      }).pipe(Effect.provide(fsLayer))
    }),
  )

  it.live("clears stale SessionCwd on Session.move across projects so tools never operate on old project", () =>
    Effect.gen(function* () {
      const root = yield* tmpdirScoped("jocode-session-move-cwd-")
      const projectA = path.join(root.path, "project-a")
      const projectASub = path.join(projectA, "sub")
      const projectB = path.join(root.path, "project-b")
      yield* Effect.promise(async () => {
        await fs.mkdir(projectASub, { recursive: true })
        await fs.mkdir(projectB, { recursive: true })
        await fs.writeFile(path.join(projectA, "secret.txt"), "from-project-a\n")
      })

      const sessionLayer = AppNodeBuilder.build(
        LayerNode.group([
          Database.node,
          Bus.node,
          SessionProjector.node,
          SessionStore.node,
          Session.node,
        ]),
        [
          Project.node.replace(globalProjectNode),
          LocationServiceMap.node.replace(promptLocationNode),
          SessionExecution.node.replace(SessionExecution.noopLayer),
        ],
      )

      let createdId: Session.ID | undefined
      yield* Effect.gen(function* () {
        const sessions = yield* Session.Service
        const database = yield* Database.Service
        const movedID = (yield* sessions.create({
          location: Location.Ref.make({ directory: AbsolutePath.make(projectA) }),
          cwd: { absolute: AbsolutePath.make(projectASub), environment: { id: Environment.localID } },
          metadata: { tag: "keep-on-move" },
        })).id
        createdId = movedID

        expect(yield* sessions.cwd(movedID)).toEqual({
          absolute: AbsolutePath.make(projectASub),
          environment: { id: Environment.localID },
        })

        // Move session to projectB and verify stale cwd is cleared while clean metadata stays intact
        yield* sessions.move({
          sessionID: movedID,
          directory: AbsolutePath.make(projectB),
        })

        const moved = yield* sessions.get(movedID)
        expect(path.resolve(moved.location.directory).toLowerCase()).toBe(path.resolve(projectB).toLowerCase())
        expect(moved.metadata).toEqual({ tag: "keep-on-move" })
        expect(yield* sessions.cwd(movedID)).toBeUndefined()
        expect(yield* SessionCwd.read(database.db, movedID)).toBeUndefined()

        // Resolving SessionCwd inside projectB with `machines` enabled now falls back cleanly to projectB
        const activeCwd = yield* SessionCwd.current(movedID).pipe(
          Effect.provide(Flag.testLayer([], { overrides: "machines" })),
          Effect.provideService(
            Environment.Service,
            Environment.make(Environment.localID, makeMemoryDriver()),
          ),
        )
        expect(activeCwd).toBeUndefined()

        // Execute WriteTool in projectB location with CurrentWorkingDirectory derived from activeCwd
        const assertions: Permission.AssertInput[] = []
        yield* Effect.gen(function* () {
          const registry = yield* Tool.Service
          const writeRes = yield* executeTool(registry, {
            sessionID: movedID,
            ...toolIdentity,
            call: {
              type: "tool-call",
              id: "write-after-move",
              name: "write",
              input: { path: "moved.txt", content: "in-project-b" },
            },
          })
          expect(writeRes.status).toBe("completed")

          // Reading old projectA after moving must require external_directory approval
          const readOld = yield* executeTool(registry, {
            sessionID: movedID,
            ...toolIdentity,
            call: {
              type: "tool-call",
              id: "read-old-after-move",
              name: "read",
              input: { path: path.join(projectA, "secret.txt") },
            },
          })
          expect(readOld.status).toBe("completed")
          expect(assertions.map((item) => item.action)).toEqual(["edit", "external_directory", "read"])
        }).pipe(
          Effect.provideService(Environment.CurrentWorkingDirectory, activeCwd),
          Effect.provide(
            buildToolLayer(projectB, {
              permissionOverride: permissionLayer({
                assert: (input) => Effect.sync(() => void assertions.push(input)),
              }),
            }),
          ),
        )

        expect(yield* Effect.promise(() => fs.readFile(path.join(projectB, "moved.txt"), "utf8"))).toBe("in-project-b")
        expect(yield* Effect.promise(() => Bun.file(path.join(projectASub, "moved.txt")).exists())).toBe(false)
      }).pipe(Effect.provide(sessionLayer))

      expect(createdId).toBeDefined()
    }),
  )
})

import fs from "node:fs/promises"
import path from "node:path"
import { describe, expect } from "bun:test"
import { Effect, Layer } from "effect"
import { Agent } from "@opencode/core/agent"
import { Bus } from "@opencode/core/bus"
import { Config } from "@opencode/core/config"
import { Database } from "@opencode/core/database/database"
import { AppNodeBuilder } from "@opencode/core/effect/app-node-builder"
import { Environment } from "@opencode/core/environment/index"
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
import { SessionInstructions } from "@opencode/core/session/instructions"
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
import { disabledPersistentPtyLayer } from "./fixture/persistent-pty"
import { tmpdirScoped } from "./fixture/tmpdir"
import { it } from "./lib/effect"
import { permissionLayer } from "./lib/permission"
import { executeTool, registerToolPlugin, toolIdentity, type ToolExecution } from "./lib/tool"

const sessionID = Session.ID.make("ses_symlink_boundary_sec")
const dirLinkType = process.platform === "win32" ? "junction" : "dir"

const symlinkToolsNode = makeLocationNode({
  name: "test/symlink-boundary-tools",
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
      symlinkToolsNode,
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

const seedPermissions = (directory: string, agentPermissions: Permission.Ruleset) =>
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
        slug: "symlink-security",
        version: "test",
        agent: toolIdentity.agent,
        permission: [],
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

async function tryFileSymlink(target: string, link: string) {
  try {
    await fs.symlink(target, link, "file")
    return true
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && (error.code === "EPERM" || error.code === "EACCES")) {
      return false
    }
    throw error
  }
}

describe("Symlink & junction boundary security", () => {
  it.live("blocks unapproved reads, writes, edits, patches, globs, greps, and shell cd through external links", () =>
    Effect.gen(function* () {
      const root = yield* tmpdirScoped("jocode-sym-sec-")
      const projectA = path.join(root.path, "project-a")
      const projectB = path.join(root.path, "project-b")
      const outside = path.join(root.path, "outside")
      const outside2 = path.join(root.path, "outside-2")
      const goneDir = path.join(root.path, "missing-outside-dir")

      const extSecret = path.join(outside, "secret.txt")
      const extVictim = path.join(outside, "victim.txt")
      const extDeep = path.join(outside2, "deep.txt")
      const extBFile = path.join(projectB, "b-secret.txt")
      const brokenTarget = path.join(outside, "created-via-broken.txt")

      const hasFileSymlink = yield* Effect.promise(async () => {
        await fs.mkdir(projectA, { recursive: true })
        await fs.mkdir(projectB, { recursive: true })
        await fs.mkdir(outside, { recursive: true })
        await fs.mkdir(outside2, { recursive: true })
        await fs.mkdir(goneDir, { recursive: true })

        await fs.writeFile(path.join(projectA, "safe.txt"), "safe-inside\n")
        await fs.writeFile(extSecret, "outside-secret-needle\n")
        await fs.writeFile(extVictim, "keep-victim\n")
        await fs.writeFile(extDeep, "deep-chain-needle\n")
        await fs.writeFile(extBFile, "project-b-needle\n")

        // Directory symlink / Windows NTFS junction to outside and Project B
        await fs.symlink(outside, path.join(projectA, "ext-dir"), dirLinkType)
        await fs.symlink(projectB, path.join(projectA, "link-to-b"), dirLinkType)

        // Nested directory symlink chain: projA/chain-dir -> outside/hop -> outside2
        await fs.symlink(outside2, path.join(outside, "hop"), dirLinkType)
        await fs.symlink(path.join(outside, "hop"), path.join(projectA, "chain-dir"), dirLinkType)

        // Broken directory junction (target removed after link creation)
        await fs.symlink(goneDir, path.join(projectA, "broken-dir"), dirLinkType)
        await fs.rmdir(goneDir)

        const fileLinkOk = await tryFileSymlink(extSecret, path.join(projectA, "file-link.txt"))
        if (fileLinkOk) {
          await tryFileSymlink(brokenTarget, path.join(projectA, "broken-file.txt"))
          await tryFileSymlink(path.join(projectA, "ext-dir", "secret.txt"), path.join(projectA, "nested-file.txt"))
        }
        return fileLinkOk
      })

      yield* Effect.gen(function* () {
        yield* seedPermissions(projectA, [
          { action: "*", resource: "*", effect: "allow" },
          { action: "external_directory", resource: "*", effect: "deny" },
        ])
        const registry = yield* Tool.Service

        const expectDenied = (result: ToolExecution) => {
          expect(result.status).toBe("error")
          expect(result.error?.message).toContain("Permission denied: external_directory")
        }

        // 1. Directory junction / dir symlink to outside + Project B + nested chain across all tools
        for (const [id, tool, input] of [
          ["read-ext-dir", "read", { path: "ext-dir/secret.txt" }],
          ["read-ext-dir-list", "read", { path: "ext-dir" }],
          ["read-link-b", "read", { path: "link-to-b/b-secret.txt" }],
          ["read-chain-dir", "read", { path: "chain-dir/deep.txt" }],
          ["write-ext-dir", "write", { path: "ext-dir/pwned.txt", content: "pwned" }],
          ["write-link-b", "write", { path: "link-to-b/pwned-b.txt", content: "pwned" }],
          ["write-chain-dir", "write", { path: "chain-dir/pwned-2.txt", content: "pwned" }],
          ["write-broken-dir", "write", { path: "broken-dir/sub/pwned.txt", content: "pwned" }],
          ["edit-ext-dir", "edit", { path: "ext-dir/secret.txt", oldString: "outside-secret-needle", newString: "x" }],
          [
            "patch-add-ext-dir",
            "patch",
            { patchText: "*** Begin Patch\n*** Add File: ext-dir/added.txt\n+pwned\n*** End Patch" },
          ],
          [
            "patch-del-ext-dir",
            "patch",
            { patchText: "*** Begin Patch\n*** Delete File: ext-dir/victim.txt\n*** End Patch" },
          ],
          [
            "patch-move-into-ext-dir",
            "patch",
            { patchText: "*** Begin Patch\n*** Update File: safe.txt\n*** Move to: ext-dir/moved.txt\n@@\n-safe-inside\n+escaped\n*** End Patch" },
          ],
          ["glob-ext-dir", "glob", { path: "ext-dir", pattern: "*.txt" }],
          ["glob-link-b", "glob", { path: "link-to-b", pattern: "*.txt" }],
          ["glob-chain-dir", "glob", { path: "chain-dir", pattern: "*.txt" }],
          ["grep-ext-dir", "grep", { path: "ext-dir", pattern: "outside-secret-needle" }],
          ["grep-link-b", "grep", { path: "link-to-b", pattern: "project-b-needle" }],
          ["grep-chain-dir", "grep", { path: "chain-dir", pattern: "deep-chain-needle" }],
          ["shell-cd-ext-dir", "shell", { command: "cd ext-dir && node -e \"process.stdout.write(process.cwd())\"" }],
          ["shell-cd-dotdot-ext", "shell", { command: "cd ext-dir/.. && node -e \"process.stdout.write(process.cwd())\"" }],
          ["shell-workdir-junc", "shell", { command: "node -e \"process.stdout.write(process.cwd())\"", workdir: "ext-dir" }],
        ] as const) {
          expectDenied(yield* executeTool(registry, callTool(tool, input, id)))
        }

        // 2. File symlinks + broken file symlink + nested symlink chains when host supports file symlinks
        if (hasFileSymlink) {
          for (const [id, tool, input] of [
            ["read-file-link", "read", { path: "file-link.txt" }],
            ["read-nested-file", "read", { path: "nested-file.txt" }],
            ["write-file-link", "write", { path: "file-link.txt", content: "tampered" }],
            ["write-broken-file", "write", { path: "broken-file.txt", content: "created-outside" }],
            ["edit-file-link", "edit", { path: "file-link.txt", oldString: "outside-secret-needle", newString: "x" }],
            [
              "patch-update-file-link",
              "patch",
              { patchText: "*** Begin Patch\n*** Update File: file-link.txt\n@@\n-outside-secret-needle\n+x\n*** End Patch" },
            ],
            [
              "patch-del-file-link",
              "patch",
              { patchText: "*** Begin Patch\n*** Delete File: file-link.txt\n*** End Patch" },
            ],
            ["grep-file-link", "grep", { path: "file-link.txt", pattern: "outside-secret-needle" }],
          ] as const) {
            expectDenied(yield* executeTool(registry, callTool(tool, input, id)))
          }
        }

        // Verify zero mutations escaped projectA
        expect(yield* Effect.promise(() => fs.readFile(extSecret, "utf8"))).toBe("outside-secret-needle\n")
        expect(yield* Effect.promise(() => fs.readFile(extVictim, "utf8"))).toBe("keep-victim\n")
        expect(yield* Effect.promise(() => fs.readFile(extDeep, "utf8"))).toBe("deep-chain-needle\n")
        expect(yield* Effect.promise(() => fs.readFile(extBFile, "utf8"))).toBe("project-b-needle\n")
        expect(yield* Effect.promise(() => fs.readFile(path.join(projectA, "safe.txt"), "utf8"))).toBe("safe-inside\n")
        for (const absent of [
          path.join(outside, "pwned.txt"),
          path.join(outside, "added.txt"),
          path.join(outside, "moved.txt"),
          path.join(projectB, "pwned-b.txt"),
          path.join(outside2, "pwned-2.txt"),
          path.join(goneDir, "sub", "pwned.txt"),
          brokenTarget,
        ]) {
          expect(yield* Effect.promise(() => Bun.file(absent).exists())).toBe(false)
        }
      }).pipe(Effect.provide(buildToolLayer(projectA)))

      // 3. FileSystem.Service.read enforces realpath containment on all escaping link shapes
      const fsLayer = LayerNode.compile(FileSystem.node, {
        replacements: [
          Location.node.replace(
            Layer.succeed(Location.Service, Location.Service.of(location({ directory: AbsolutePath.make(projectA) }))),
          ),
        ],
      })
      yield* Effect.gen(function* () {
        const fsService = yield* FileSystem.Service
        for (const p of ["ext-dir/secret.txt", "link-to-b/b-secret.txt", "chain-dir/deep.txt"]) {
          expect(yield* Effect.flip(fsService.read({ path: RelativePath.make(p) }))).toBeInstanceOf(
            FileSystem.NotFoundError,
          )
        }
        if (hasFileSymlink) {
          for (const p of ["file-link.txt", "broken-file.txt", "nested-file.txt"]) {
            expect(yield* Effect.flip(fsService.read({ path: RelativePath.make(p) }))).toBeInstanceOf(
              FileSystem.NotFoundError,
            )
          }
        }
      }).pipe(Effect.provide(fsLayer))
    }),
  )

  it.live("prevents indirect escapes across approved external directories and preserves .env deny rules", () =>
    Effect.gen(function* () {
      const root = yield* tmpdirScoped("jocode-sym-indirect-")
      const projectA = path.join(root.path, "project-a")
      const approved = path.join(root.path, "approved")
      const forbidden = path.join(root.path, "forbidden")

      const hasFileSymlink = yield* Effect.promise(async () => {
        await fs.mkdir(projectA, { recursive: true })
        await fs.mkdir(approved, { recursive: true })
        await fs.mkdir(forbidden, { recursive: true })
        await fs.writeFile(path.join(approved, ".env"), "API_KEY=secret\n")
        await fs.writeFile(path.join(forbidden, "token.txt"), "forbidden-token\n")
        await fs.symlink(forbidden, path.join(approved, "hop-forbidden"), dirLinkType)
        const ok = await tryFileSymlink(path.join(approved, ".env"), path.join(projectA, "innocent.txt"))
        return ok
      })

      yield* Effect.gen(function* () {
        yield* seedPermissions(projectA, [
          { action: "*", resource: "*", effect: "allow" },
          { action: "external_directory", resource: "*", effect: "deny" },
          { action: "external_directory", resource: path.join(approved, "*").replaceAll("\\", "/"), effect: "allow" },
          { action: "read", resource: "*.env", effect: "deny" },
        ])
        const registry = yield* Tool.Service

        // Even with approved/* allowed, hopping from approved/ into forbidden/ is still denied
        const sneakyRead = yield* executeTool(
          registry,
          callTool("read", { path: path.join(approved, "hop-forbidden", "token.txt") }, "sneaky-hop"),
        )
        expect(sneakyRead.status).toBe("error")
        expect(sneakyRead.error?.message).toContain("Permission denied: external_directory")

        // Denying *.env still denies symlinked innocent.txt -> approved/.env even with approved/* allowed
        if (hasFileSymlink) {
          const envSymlinkRead = yield* executeTool(
            registry,
            callTool("read", { path: "innocent.txt" }, "env-via-symlink"),
          )
          expect(envSymlinkRead.status).toBe("error")
          expect(envSymlinkRead.error?.message).toContain("Permission denied: read")
        }
      }).pipe(Effect.provide(buildToolLayer(projectA)))
    }),
  )

  it.live("closes TOCTOU symlink/junction swaps between authorization and tool I/O", () =>
    Effect.gen(function* () {
      const root = yield* tmpdirScoped("jocode-sym-toctou-")
      const projectA = path.join(root.path, "project-a")
      const outside = path.join(root.path, "outside")
      const swapDir = path.join(projectA, "race-dir")
      const targetFile = path.join(outside, "target.txt")

      yield* Effect.promise(async () => {
        await fs.mkdir(swapDir, { recursive: true })
        await fs.mkdir(outside, { recursive: true })
        await fs.writeFile(path.join(swapDir, "target.txt"), "internal-before\n")
        await fs.writeFile(targetFile, "untouched-external\n")
      })

      let swapped = false
      const toctouPermission = permissionLayer({
        assert: (input) =>
          Effect.promise(async () => {
            if (!swapped && input.action === "edit") {
              swapped = true
              await fs.rm(swapDir, { recursive: true, force: true })
              await fs.symlink(outside, swapDir, dirLinkType)
            }
          }),
      })

      yield* Effect.gen(function* () {
        const registry = yield* Tool.Service
        const access = yield* FileAccess.Service
        const preSwapTarget = yield* access.resolve({ path: "race-dir/target.txt", kind: "file" })
        expect(preSwapTarget.externalDirectory).toBeUndefined()

        const writeRes = yield* executeTool(
          registry,
          callTool("write", { path: "race-dir/target.txt", content: "toctou-overwrite" }, "toctou-write"),
        )
        expect(writeRes.status).toBe("error")
        expect(writeRes.error?.message).toContain("Unable to write race-dir/target.txt")
        expect(yield* Effect.promise(() => fs.readFile(targetFile, "utf8"))).toBe("untouched-external\n")

        const verifyErr = yield* FileAccess.verifyTarget(preSwapTarget).pipe(Effect.flip)
        expect(verifyErr._tag).toBe("Environment.Failed")
        expect(String(verifyErr.cause)).toContain("escaped project boundary")
      }).pipe(Effect.provide(buildToolLayer(projectA, { permissionOverride: toctouPermission })))
    }),
  )

  it.live("preserves legitimate internal symlinks, symlinked project roots, and explicitly approved external symlinks", () =>
    Effect.gen(function* () {
      const root = yield* tmpdirScoped("jocode-sym-legit-")
      const projectA = path.join(root.path, "project-a")
      const projectAlias = path.join(root.path, "project-alias")
      const outside = path.join(root.path, "outside")
      const realSub = path.join(projectA, "real-sub")
      const internalLinkDir = path.join(projectA, "in-dir")
      const extDirLink = path.join(projectA, "ext-dir")
      const extFile = path.join(outside, "ext.txt")
      const extSecondFile = path.join(outside, "keep.txt")

      const hasFileSymlink = yield* Effect.promise(async () => {
        await fs.mkdir(realSub, { recursive: true })
        await fs.mkdir(outside, { recursive: true })
        await fs.writeFile(path.join(realSub, "inside.txt"), "inside-needle\n")
        await fs.writeFile(extFile, "ext-before\n")
        await fs.writeFile(extSecondFile, "keep-ext-target\n")
        await fs.symlink(projectA, projectAlias, dirLinkType)
        await fs.symlink(realSub, internalLinkDir, dirLinkType)
        await fs.symlink(outside, extDirLink, dirLinkType)
        const ok = await tryFileSymlink(extSecondFile, path.join(projectA, "ext-file.txt"))
        return ok
      })

      // 1. Inside symlinked project root with external_directory: deny — internal symlinks work without prompts
      yield* Effect.gen(function* () {
        yield* seedPermissions(projectAlias, [
          { action: "*", resource: "*", effect: "allow" },
          { action: "external_directory", resource: "*", effect: "deny" },
        ])
        const registry = yield* Tool.Service

        expect((yield* executeTool(registry, callTool("read", { path: "in-dir/inside.txt" }, "in-read"))).status).toBe(
          "completed",
        )
        expect(
          (yield* executeTool(registry, callTool("write", { path: "in-dir/created.txt", content: "ok" }, "in-write")))
            .status,
        ).toBe("completed")
        expect(
          (yield* executeTool(
            registry,
            callTool("edit", { path: "in-dir/inside.txt", oldString: "inside-needle", newString: "inside-ok" }, "in-edit"),
          )).status,
        ).toBe("completed")
        expect((yield* executeTool(registry, callTool("glob", { path: "in-dir", pattern: "*.txt" }, "in-glob"))).status).toBe(
          "completed",
        )
        expect(
          (yield* executeTool(registry, callTool("grep", { path: "in-dir", pattern: "inside-ok" }, "in-grep"))).status,
        ).toBe("completed")
        expect(
          (yield* executeTool(
            registry,
            callTool("shell", { command: "cd in-dir && node -e \"process.stdout.write(process.cwd())\"" }, "in-shell"),
          )).status,
        ).toBe("completed")
      }).pipe(Effect.provide(buildToolLayer(projectAlias)))

      // 2. When external_directory IS explicitly allowed for outside/*, external symlink workflows work cleanly
      const assertions: Permission.AssertInput[] = []
      yield* Effect.gen(function* () {
        const registry = yield* Tool.Service
        expect((yield* executeTool(registry, callTool("read", { path: "ext-dir/ext.txt" }, "allow-ext-read"))).status).toBe(
          "completed",
        )
        expect(
          (yield* executeTool(
            registry,
            callTool("edit", { path: "ext-dir/ext.txt", oldString: "ext-before", newString: "ext-after" }, "allow-ext-edit"),
          )).status,
        ).toBe("completed")
        expect(yield* Effect.promise(() => fs.readFile(extFile, "utf8"))).toBe("ext-after\n")
        expect(
          (yield* executeTool(registry, callTool("glob", { path: "ext-dir", pattern: "*.txt" }, "allow-ext-glob"))).status,
        ).toBe("completed")
        expect(
          (yield* executeTool(registry, callTool("grep", { path: "ext-dir", pattern: "ext-after" }, "allow-ext-grep"))).status,
        ).toBe("completed")
        expect(
          (yield* executeTool(
            registry,
            callTool("shell", { command: "cd ext-dir && node -e \"process.stdout.write(process.cwd())\"" }, "allow-ext-shell"),
          )).status,
        ).toBe("completed")

        // Deleting a symlink via patch unlinks the link without deleting the external target file
        if (hasFileSymlink) {
          const delRes = yield* executeTool(
            registry,
            callTool(
              "patch",
              { patchText: "*** Begin Patch\n*** Delete File: ext-file.txt\n*** End Patch" },
              "allow-patch-del-link",
            ),
          )
          expect(delRes.status).toBe("completed")
          expect(yield* Effect.promise(() => Bun.file(path.join(projectA, "ext-file.txt")).exists())).toBe(false)
          expect(yield* Effect.promise(() => fs.readFile(extSecondFile, "utf8"))).toBe("keep-ext-target\n")
        }

        const externalChecks = assertions.filter((item) => item.action === "external_directory")
        expect(externalChecks.length).toBeGreaterThanOrEqual(5)
        for (const check of externalChecks) {
          expect(check.resources).toEqual([path.join(outside, "*").replaceAll("\\", "/")])
        }
      }).pipe(
        Effect.provide(
          buildToolLayer(projectA, {
            permissionOverride: permissionLayer({
              assert: (input) => Effect.sync(() => void assertions.push(input)),
            }),
          }),
        ),
      )
    }),
  )
})

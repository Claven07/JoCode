export * as FileAccess from "./file-access.js"

import { makeLocationNode } from "@opencode/util/effect/app-node"
import { FSUtil } from "@opencode/util/fs-util"
import { Global } from "@opencode/util/global"
import { Array, Context, Effect, Layer, Option, Result, Schema } from "effect"
import path from "path"
import { Environments } from "./environments.js"
import { Environment } from "./environment/index.js"
import { EnvironmentPath } from "./environment/path.js"
import { Flag } from "./flag.js"
import { Location } from "./location.js"
import { Permission } from "./permission.js"
import { Project } from "./project.js"
import { AbsolutePath } from "./schema.js"
import type { SessionErrors } from "./session/error.js"
import type { Tool } from "./tool.js"

export const Kind = Schema.Literals(["file", "directory"])
export type Kind = typeof Kind.Type

export const ResolveInput = Schema.Struct({
  path: Schema.String,
  /** Selects the external approval boundary; it does not validate the target type. */
  kind: Kind.pipe(Schema.optional),
  /** The directory and machine the text was written in, for a path derived from an existing target. */
  base: Environment.Place.pipe(Schema.optional),
})
export type ResolveInput = typeof ResolveInput.Type

export interface ExternalDirectoryAuthorization {
  readonly action: "external_directory"
  /** Lexical directory used as the external approval boundary. */
  readonly directory: AbsolutePath
  readonly resource: string
  readonly save?: string
}

export interface Target {
  readonly absolute: AbsolutePath
  /** Canonical path resolved through host symlinks/junctions when the environment supports canonicalization. */
  readonly canonical?: AbsolutePath
  /** Location-relative for internal paths, absolute for external paths. */
  readonly resource: string
  readonly externalDirectory?: ExternalDirectoryAuthorization
  /** Where the target lives. Tools act on the target through this, not through a captured Environment. */
  readonly environment: Environment.Interface
  /** The machine the file is on, when it is not on this server. */
  readonly machine?: Environment.ID
}

/** Strips Windows device/NT link prefixes (`\\?\`, `\??\`) returned by some `readlink` implementations. */
const stripWindowsLinkPrefix = (value: string, rules: path.PlatformPath) => {
  if (rules !== path.win32) return value
  if (value.startsWith("\\\\?\\UNC\\") || value.startsWith("\\??\\UNC\\")) return `\\\\${value.slice(8)}`
  if (/^(?:\\\\\?\\|\\\?\?\\)[A-Za-z]:[\\/]/.test(value)) return value.slice(4)
  return value
}

/**
 * Resolves `targetPath` to its canonical target path through existing symlinks, Windows directory junctions,
 * nested link chains, and broken/prospective tails. Returns `targetPath` when the backend does not expose `realpath`.
 */
export const canonicalize = Effect.fnUntraced(function* (
  files: Environment.Files,
  targetPath: AbsolutePath,
  rules: path.PlatformPath,
): Effect.fn.Return<AbsolutePath, Environment.Failed> {
  const realpath = files.realpath
  if (!realpath) return targetPath

  const normalize = (value: string) => AbsolutePath.make(rules.resolve(value))
  let current = targetPath
  const tail: string[] = []
  let hops = 0
  const maxHops = 40

  while (true) {
    if (tail.length === 0) {
      const resolved = yield* Effect.result(realpath(current))
      if (Result.isSuccess(resolved)) return normalize(resolved.success)
      if (resolved.failure._tag !== "Environment.NotFound") return yield* resolved.failure
    }

    const info = yield* Effect.result(files.stat(current))
    if (Result.isSuccess(info)) {
      if (info.success.type === "symlink") {
        if (!files.readlink) {
          return yield* new Environment.Failed({
            path: targetPath,
            cause: new Error(`Unable to resolve symlink target: ${current}`),
          })
        }
        hops += 1
        if (hops > maxHops) {
          return yield* new Environment.Failed({
            path: targetPath,
            cause: new Error(`Too many levels of symbolic links: ${targetPath}`),
          })
        }
        const rawTarget = yield* files.readlink(current).pipe(
          Effect.mapError((error) =>
            error instanceof Environment.Failed
              ? error
              : new Environment.Failed({ path: targetPath, cause: error }),
          ),
        )
        const linkTarget = stripWindowsLinkPrefix(rawTarget, rules)
        const resolvedBase = rules.resolve(rules.dirname(current), linkTarget)
        const rebuilt = tail.length > 0 ? rules.join(resolvedBase, ...tail.toReversed()) : resolvedBase
        tail.length = 0
        current = AbsolutePath.make(rebuilt)
        continue
      }

      const resolved = yield* realpath(current).pipe(
        Effect.mapError((error) =>
          error instanceof Environment.Failed
            ? error
            : new Environment.Failed({ path: targetPath, cause: error }),
        ),
      )
      return normalize(tail.length > 0 ? rules.join(resolved, ...tail.toReversed()) : resolved)
    }

    if (info.failure._tag !== "Environment.NotFound") return yield* info.failure

    const parent = rules.dirname(current)
    if (parent === current) {
      return normalize(tail.length > 0 ? rules.join(current, ...tail.toReversed()) : current)
    }
    tail.push(rules.basename(current))
    current = AbsolutePath.make(parent)
  }
})

/** Returns the canonical target path for externalized targets so OS operations do not follow mutable links. */
export const ioTarget = (target: Target): AbsolutePath =>
  target.externalDirectory ? (target.canonical ?? target.absolute) : target.absolute

/**
 * Re-verifies canonical containment of `target` against its authorized boundary immediately before filesystem I/O
 * to prevent time-of-check/time-of-use symlink swaps.
 */
export const verifyTarget = Effect.fn("FileAccess.verifyTarget")(function* (target: Target) {
  if (!target.environment.available || !target.environment.files.realpath || target.machine !== undefined) return
  const rules = target.environment.path
  const current = yield* canonicalize(target.environment.files, target.absolute, rules)
  if (target.externalDirectory !== undefined) {
    const approved = yield* canonicalize(target.environment.files, target.externalDirectory.directory, rules)
    if (!FSUtil.contains(approved, current, rules)) {
      return yield* new Environment.Failed({
        path: target.absolute,
        cause: new Error(
          `Target path escaped approved external boundary (${target.externalDirectory.directory}): ${current}`,
        ),
      })
    }
    return
  }
  const location = Option.getOrUndefined(yield* Effect.serviceOption(Location.Service))
  if (!location) return
  const workingDirectory = Option.getOrUndefined(yield* Effect.serviceOption(Environment.CurrentWorkingDirectory))
  const active =
    workingDirectory && workingDirectory.environment.id === target.environment.id
      ? workingDirectory.absolute
      : location.directory
  const activeRoot = yield* canonicalize(target.environment.files, active, rules)
  if (FSUtil.contains(activeRoot, current, rules)) return
  const worktree = rules.resolve(location.project.directory)
  if (worktree !== rules.parse(worktree).root) {
    const worktreeRoot = yield* canonicalize(target.environment.files, AbsolutePath.make(worktree), rules)
    if (FSUtil.contains(worktreeRoot, current, rules)) return
  }
  return yield* new Environment.Failed({
    path: target.absolute,
    cause: new Error(`Target path escaped project boundary via symlink or junction: ${current}`),
  })
})

const hasSave = (
  item: ExternalDirectoryAuthorization,
): item is ExternalDirectoryAuthorization & { readonly save: string } => item.save !== undefined

export function externalDirectoryRequest(targets: readonly Target[]) {
  const external = Array.dedupeWith(
    targets.flatMap((target) => (target.externalDirectory ? [target.externalDirectory] : [])),
    (left, right) => left.resource === right.resource,
  )
  if (external.length === 0) return
  return {
    action: "external_directory",
    resources: external.map((item) => item.resource),
    save: external.every(hasSave) ? external.map((item) => item.save) : undefined,
  }
}

/**
 * Identifies a target's file: the same path in two environments is two files. The id's length comes first so no
 * id and path can read as another pair's key, and the keys of one environment sort as its paths do.
 */
export const key = (target: { readonly absolute: string; readonly environment: { readonly id: Environment.ID } }) =>
  `${target.environment.id.length}:${target.environment.id}:${target.absolute}`

/** The rule "always" saves for a file action: every file on the target's machine. */
export const always = (target: Target) => (target.machine ? EnvironmentPath.format(target.machine, "*") : "*")

/** The parent directory of a resolved target, as a `Place` for resolving sibling paths in the same environment. */
export const parent = (target: {
  readonly absolute: string
  readonly environment: { readonly id: Environment.ID; readonly path: path.PlatformPath }
}): Environment.Place => ({
  absolute: AbsolutePath.make(target.environment.path.dirname(target.absolute)),
  environment: { id: target.environment.id },
})

export type Invocation = Pick<Tool.Context, "sessionID" | "agent" | "messageID" | "id">

export interface ReadOptions {
  /** A target already authorized by this invocation, used for filename recovery. */
  readonly siblingOf: Target
}

export interface Interface {
  /**
   * Where a typed path points, from its text: no disk is touched and no machine is called. A path on a machine follows
   * the path rules of that machine's live hello, held in memory, and one that starts at its home takes the home from
   * it. It fails when the machine is offline, when the path is not absolute by those rules, and for a home path on an
   * unknown machine.
   */
  readonly locate: (path: string, base?: Environment.Place) => Effect.Effect<Environment.Place, Environment.Failed>
  /** Resolve a lexical path and its permission resources, without requesting approval. */
  readonly resolve: (input: ResolveInput) => Effect.Effect<Target, Environment.Failed>
  /** Approve external directories in one batch, preserving first-seen resource order. */
  readonly authorizeExternal: (
    targets: readonly Target[],
    context: Invocation,
    metadata?: Permission.AssertInput["metadata"],
  ) => Effect.Effect<void, Environment.Failed | Permission.Error | SessionErrors.NotFoundError>
  /** Resolve a read target and obtain external-directory approval before read approval. */
  readonly authorizeRead: (
    file: string,
    context: Invocation,
    options?: ReadOptions,
  ) => Effect.Effect<Target, Environment.Failed | Permission.Error | SessionErrors.NotFoundError>
}

export class Service extends Context.Service<Service, Interface>()("@opencode/FileAccess") {}

/** Expand a leading ~ and normalize Windows shell paths before lexical resolution. */
export const resolvePath = (directory: string, input: string, home = Global.Path.home) => {
  const normalized = FSUtil.windowsPath(input)
  return path.resolve(
    directory,
    normalized === "~"
      ? home
      : normalized.startsWith("~/") || (process.platform === "win32" && normalized.startsWith("~\\"))
        ? path.join(home, normalized.slice(2))
        : normalized,
  )
}

interface Placed {
  readonly place: Environment.Place
  readonly target?: Environment.Interface
  readonly ready?: boolean
}

const slash = (value: string) => value.replaceAll("\\", "/")

const layer = Layer.effect(
  Service,
  Effect.gen(function* () {
    const environment = yield* Environment.Service
    const exists = (file: string) => Environment.exists(environment.files, file)
    const location = yield* Location.Service
    const currentWorkingDirectory = yield* Environment.workingDirectoryResolver
    const permission = yield* Permission.Service
    const flags = yield* Flag.Service
    const environments = yield* Environments.Service
    // Checks `id === Environment.localID` rather than `environment.local` so bare server Locations on runtimes without
    // a host OS (such as workerd) can still address remote workspaces and paired machines, while sandboxed workspace
    // Locations (`wrk_...`) stay confined to their own environment.
    const isServerLocation = environment.id === Environment.localID

    // Nothing on an offline machine is resolved or asked for: its files wait on its worker, and its path rules on the
    // worker's next hello. A cold workspace sandbox is not offline, it wakes on its first operation.
    const reachable = Effect.fnUntraced(function* (id: Environment.ID, text: string) {
      const availability = yield* environments.availability(id)
      if (availability._tag === "Unavailable")
        return yield* new Environment.Failed({ path: text, cause: availability.error })
      return availability._tag === "Ready"
    })

    // The flag and the working directory are read once per operation by `locate` and `resolve`, which both call this.
    const place = Effect.fnUntraced(function* (
      text: string,
      base: Environment.Place | undefined,
      enabled: boolean,
      workingDirectory: Environment.Place,
    ) {
      // Only text the model typed on the server's own Location can address another environment: a sandboxed workspace
      // Location stays confined to its own environment and cannot escape to `local:/...`, paired machines, or other
      // sandboxes. Text derived from a target is always a plain path in that target's environment.
      const crossEnvironment = enabled && isServerLocation
      const parsed =
        !base && crossEnvironment
          ? yield* EnvironmentPath.typed(text, environments.has).pipe(
              Effect.catchTag("Machine.NotAbsolute", (cause) =>
                Effect.flatMap(environments.get(cause.machine), (known) =>
                  Effect.fail(
                    known.path === path.win32
                      ? new EnvironmentPath.NotAbsolute({ machine: cause.machine, windows: true })
                      : cause,
                  ),
                ),
              ),
              Effect.mapError((cause) => new Environment.Failed({ path: text, cause })),
            )
          : undefined
      const from = base ?? workingDirectory
      const id = parsed?.environment ?? from.environment.id
      const sameEnvironment = id === environment.id
      const written = parsed?.path ?? text
      if (written.includes("\0")) {
        return yield* new Environment.Failed({
          path: text,
          cause: new Error("Invalid path: contains NUL byte"),
        })
      }
      const origin = sameEnvironment && parsed ? location.directory : from.absolute
      if (sameEnvironment && environment.local) {
        if (environment.path === path.win32) {
          const normalized = FSUtil.windowsPath(written)
          const isHome = normalized === "~" || normalized.startsWith("~/") || normalized.startsWith("~\\")
          if (!isHome && environment.path.parse(normalized).root.length === 2) {
            return yield* new Environment.Failed({
              path: text,
              cause: new EnvironmentPath.NotAbsolute({ machine: id, windows: true }),
            })
          }
        }
        return {
          place: {
            absolute: AbsolutePath.make(resolvePath(origin, written)),
            environment: { id },
          },
          target: environment,
        } satisfies Placed
      }
      // Non-local Locations (e.g. a workspace sandbox or bare workerd) and other environments follow their own path
      // rules (falling back to POSIX when unknown), never host Global.Path.home or host node:path. Only `~` and `~/`,
      // and `~\` on Windows, are expanded when the target environment exposes `home` (e.g. a paired machine's hello or
      // a sandbox with home). With the flag off no cross-environment home is asked for, so a base on another machine
      // refuses every `~`.
      const isHome = written === "~" || written.startsWith("~/") || written.startsWith("~\\")
      const target = sameEnvironment
        ? environment
        : crossEnvironment
          ? yield* environments
              .lookup(id)
              .pipe(
                Effect.catch((cause) =>
                  isHome ? Effect.fail(new Environment.Failed({ path: text, cause })) : Effect.undefined,
                ),
              )
          : undefined
      const ready = !sameEnvironment && target ? yield* reachable(id, text) : undefined
      const rules = target ? target.path : path.posix
      const windows = rules === path.win32
      const home =
        (sameEnvironment || crossEnvironment) && isHome && target?.home && (windows || !written.startsWith("~\\"))
          ? yield* target.home.pipe(Effect.mapError((cause) => new Environment.Failed({ path: text, cause })))
          : undefined
      const rooted = home !== undefined ? rules.join(home, written.slice(1)) : written
      // A prefixed path must be absolute by its machine's own rules, or it would resolve against this server's working
      // directory (`gpu:C:/x` on a POSIX machine, `ghost:C:/x` on an unknown one) or the worker's current drive
      // (`win:/x`). On Windows only a drive with its root (`C:\`) or a whole UNC share is: a bare drive (`C:sub`)
      // is relative to that drive's own directory, wherever it is written.
      const winRoot = windows ? rules.parse(rooted).root.length : 0
      const absolute = windows ? winRoot > 2 : rules.isAbsolute(rooted)
      if (rooted.startsWith("~") || (parsed && !absolute) || winRoot === 2)
        return yield* new Environment.Failed({
          path: text,
          cause: new EnvironmentPath.NotAbsolute({ machine: id, ...(windows ? { windows } : {}) }),
        })
      // A relative text is relative to the directory it was written in, which is the base when there is one and
      // otherwise the working directory itself: a session cwd in another environment is still a directory there.
      return {
        place: {
          absolute: AbsolutePath.make(rules.resolve(origin, rooted)),
          environment: { id },
        },
        target,
        ready,
      } satisfies Placed
    })

    const locate = Effect.fn("FileAccess.locate")(function* (text: string, base?: Environment.Place) {
      const enabled = yield* flags.enabled("machines")
      return (yield* place(text, base, enabled, yield* currentWorkingDirectory)).place
    })

    const resolve = Effect.fn("FileAccess.resolve")(function* (input: ResolveInput) {
      const enabled = yield* flags.enabled("machines")
      const workingDirectory = yield* currentWorkingDirectory
      const located = yield* place(input.path, input.base, enabled, workingDirectory)
      // A machine path is another machine's absolute path: it is never internal to this Location and never this server's.
      if (located.place.environment.id !== environment.id) {
        const inside =
          located.place.environment.id === workingDirectory.environment.id &&
          FSUtil.contains(workingDirectory.absolute, located.place.absolute, workingDirectory.environment.path)
        return yield* machineTarget(located, input.kind, inside)
      }
      const rules = environment.path
      const format = (value: string) => (rules === path.win32 ? slash(value) : value)
      const absolute = located.place.absolute
      const worktree = rules.resolve(location.project.directory)
      const worktreeNotRoot = worktree !== rules.parse(worktree).root
      const lexicalInternal =
        (located.place.environment.id === workingDirectory.environment.id &&
          FSUtil.contains(workingDirectory.absolute, absolute, rules)) ||
        (worktreeNotRoot && FSUtil.contains(worktree, absolute, rules))
      // Never wake a cold/lazy sandbox Location just to stat or canonicalize the approval boundary before permission.
      const ready =
        environment.available &&
        (environment.local || (yield* environments.availability(environment.id))._tag === "Ready")
      const canCanonicalize = ready && environment.files.realpath !== undefined
      const canonical = canCanonicalize ? yield* canonicalize(environment.files, absolute, rules) : undefined
      let canonicalInternal = true
      if (canCanonicalize && canonical !== undefined && lexicalInternal) {
        const inWorkingDir =
          located.place.environment.id === workingDirectory.environment.id &&
          FSUtil.contains(
            yield* canonicalize(workingDirectory.environment.files, workingDirectory.absolute, rules),
            canonical,
            rules,
          )
        const inWorktree =
          !inWorkingDir &&
          worktreeNotRoot &&
          FSUtil.contains(yield* canonicalize(environment.files, AbsolutePath.make(worktree), rules), canonical, rules)
        canonicalInternal = inWorkingDir || inWorktree
      }
      const internal = lexicalInternal && canonicalInternal
      if (internal) {
        // The resource stays relative to the directory the path was written in; a cwd on another machine cannot name one.
        const base =
          located.place.environment.id === workingDirectory.environment.id
            ? workingDirectory.absolute
            : location.directory
        const relative = format(rules.relative(base, absolute) || ".")
        return {
          absolute,
          ...(canonical !== undefined ? { canonical } : {}),
          // Keep local folders named like environment paths distinct from cross-environment resources; reserved prefixes
          // (`local:`, `wrk_...:`) stay escaped even with `machines` off so saved rules never collide if it turns on.
          resource: EnvironmentPath.local(relative, { reservedOnly: !enabled }),
          environment,
        } satisfies Target
      }
      const boundaryPath = canonical ?? absolute
      return {
        absolute,
        ...(canonical !== undefined ? { canonical } : {}),
        resource: format(boundaryPath),
        externalDirectory: yield* externalBoundary({
          absolute: boundaryPath,
          targetEnvironment: environment,
          kind: input.kind,
          ready,
        }),
        environment,
      } satisfies Target
    })

    const externalBoundary = Effect.fnUntraced(function* (input: {
      readonly absolute: AbsolutePath
      readonly targetEnvironment: Environment.Interface
      readonly machine?: Environment.ID
      readonly kind?: Kind
      readonly ready: boolean
    }): Effect.fn.Return<ExternalDirectoryAuthorization, Environment.Failed> {
      const rules = input.targetEnvironment.path
      const machine = input.machine
      const format = machine
        ? (value: string) => EnvironmentPath.resource(machine, value, rules)
        : (value: string) => (rules === path.win32 ? slash(value) : value)
      const type =
        input.kind ??
        (input.ready
          ? yield* Environment.typeFollowing(input.targetEnvironment.files, input.absolute).pipe(
              Effect.catchTag("Environment.NotFound", () => Effect.undefined),
            )
          : undefined)
      // When a cold sandbox's target type is unknown, narrow the boundary to the path itself rather than widening
      // to its parent directory (which would match or save a wider rule such as `wrk_...:*` on "always").
      const narrowCold = !input.ready && type === undefined
      const directory = AbsolutePath.make(
        type === "directory" || narrowCold ? input.absolute : rules.dirname(input.absolute),
      )
      const contents = format(narrowCold ? input.absolute : rules.join(directory, "*"))
      const root =
        !machine && input.ready && input.targetEnvironment.id === environment.id
          ? yield* Project.root({ exists }, directory, undefined, rules)
          : undefined
      return {
        action: "external_directory",
        directory,
        resource: contents,
        ...(narrowCold ? {} : { save: root ? format(rules.join(root, "*")) : contents }),
      }
    })

    // A machine path carries the machine name in its resources so its rules never settle a local path's. It is
    // external unless it is inside the Session's own cwd there. Type detection runs over the machine's own files; a
    // saved rule is the directory's own glob, which is what was shown, rather than a search upward from this platform.
    const machineTarget = Effect.fnUntraced(function* (
      placed: Placed,
      kind: Kind | undefined,
      insideWorkingDirectory: boolean,
    ) {
      const targetPlace = placed.place
      const targetEnvironment =
        placed.target ??
        (yield* environments
          .lookup(targetPlace.environment.id)
          .pipe(Effect.mapError((cause) => new Environment.Failed({ path: targetPlace.absolute, cause }))))
      const resource = (value: string) =>
        EnvironmentPath.resource(targetPlace.environment.id, value, targetEnvironment.path)
      if (insideWorkingDirectory) {
        return {
          absolute: targetPlace.absolute,
          resource: resource(targetPlace.absolute),
          environment: targetEnvironment,
          machine: targetPlace.environment.id,
        } satisfies Target
      }
      // Never wake a cold/lazy sandbox just to stat the approval boundary before permission is granted.
      const ready = placed.ready ?? (yield* reachable(targetPlace.environment.id, targetPlace.absolute))
      return {
        absolute: targetPlace.absolute,
        resource: resource(targetPlace.absolute),
        externalDirectory: yield* externalBoundary({
          absolute: targetPlace.absolute,
          targetEnvironment,
          machine: targetPlace.environment.id,
          kind,
          ready,
        }),
        environment: targetEnvironment,
        machine: targetPlace.environment.id,
      } satisfies Target
    })

    const authorizeExternal = Effect.fn("FileAccess.authorizeExternal")(function* (
      targets: readonly Target[],
      context: Invocation,
      metadata?: Permission.AssertInput["metadata"],
    ) {
      const request = externalDirectoryRequest(targets)
      if (!request) return
      const toInput = (item: NonNullable<ReturnType<typeof externalDirectoryRequest>>) => ({
        ...item,
        ...(metadata === undefined ? {} : { metadata }),
        ...Permission.invocation(context),
      })
      const coldInput = toInput(request)
      const narrowed = targets.filter(
        (target) =>
          target.externalDirectory !== undefined &&
          target.externalDirectory.save === undefined &&
          target.environment.available,
      )
      if (narrowed.length === 0) {
        yield* permission.assert(coldInput)
        return
      }
      const preAllowed = yield* permission.allows(coldInput)
      yield* permission.assert(coldInput)
      const warmed = yield* Effect.forEach(narrowed, (target) =>
        Effect.map(
          externalBoundary({
            absolute: target.absolute,
            targetEnvironment: target.environment,
            machine: target.machine,
            ready: true,
          }),
          (externalDirectory): Target => ({ ...target, externalDirectory }),
        ),
      )
      const warmRequest = externalDirectoryRequest(warmed)
      if (!warmRequest) return
      const warmInput = toInput(warmRequest)
      yield* preAllowed ? permission.assert(warmInput) : permission.assertNotDenied(warmInput)
    })

    const authorizeRead = Effect.fn("FileAccess.authorizeRead")(function* (
      file: string,
      context: Invocation,
      options?: ReadOptions,
    ) {
      // A local sibling keeps the Location's resolution exactly as without recovery; a machine's candidate has no
      // Location to resolve against, so it takes the machine and the sibling's directory.
      const base =
        options === undefined || options.siblingOf.environment.id === environment.id
          ? undefined
          : parent(options.siblingOf)
      const target: Target = yield* resolve({ path: file, base, kind: options ? "file" : undefined })
      const sibling =
        options !== undefined &&
        target.environment.id === options.siblingOf.environment.id &&
        target.environment.path.dirname(ioTarget(target)) ===
          options.siblingOf.environment.path.dirname(ioTarget(options.siblingOf)) &&
        target.externalDirectory?.directory === options.siblingOf.externalDirectory?.directory

      // Filename recovery shares the directory approval, but checks the recovered file's own read rules.
      if (!sibling) yield* authorizeExternal([target], context)
      yield* permission.assert({
        action: "read",
        resources: [target.resource],
        save: [always(target)],
        ...Permission.invocation(context),
      })
      return target
    })

    return Service.of({ locate, resolve, authorizeExternal, authorizeRead })
  }),
)

export const node = makeLocationNode({
  service: Service,
  layer,
  deps: [Environment.node, Environments.node, Flag.node, Location.node, Permission.node],
})

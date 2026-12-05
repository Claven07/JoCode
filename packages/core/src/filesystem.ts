export * as FileSystem from "./filesystem.js"

import { Entry, FileSystem, FindInput, Write } from "@opencode/schema/filesystem"
import { makeLocationNode } from "@opencode/util/effect/app-node"
import { FSUtil } from "@opencode/util/fs-util"
import { Global } from "@opencode/util/global"
import { Context, Effect, Layer, Option, PlatformError, Schema, Stream } from "effect"
import path from "path"
import { Environment } from "./environment/index.js"
import { canonicalize } from "./file-access.js"
import { UnavailableError } from "./filesystem/error.js"
import { FileSystemSearch } from "./filesystem/search.js"
import { Location } from "./location.js"
import { AbsolutePath, PositiveInt, RelativePath } from "./schema.js"
export { Entry, Match, Submatch } from "@opencode/schema/filesystem"
export { UnavailableError } from "./filesystem/error.js"

export interface ReadInput {
  readonly path: RelativePath
}

export interface WriteInput {
  /** Absolute, or relative to the location directory. */
  readonly path: string
  readonly data: Uint8Array
}

export class NotFoundError extends Schema.TaggedError<NotFoundError>()("FileSystem.NotFoundError", {
  path: RelativePath,
}) {}

export class DirectoryNotFoundError extends Schema.TaggedError<DirectoryNotFoundError>()(
  "FileSystem.DirectoryNotFoundError",
  {
    directory: AbsolutePath,
    cause: Schema.Defect(),
  },
) {
  override get message() {
    return `Directory not found: ${this.directory}`
  }
}

export class DirectoryAccessDeniedError extends Schema.TaggedError<DirectoryAccessDeniedError>()(
  "FileSystem.DirectoryAccessDeniedError",
  {
    directory: AbsolutePath,
    cause: Schema.Defect(),
  },
) {
  override get message() {
    return `Access denied to directory: ${this.directory}`
  }
}

export class WriteForbiddenError extends Schema.TaggedError<WriteForbiddenError>()("FileSystem.WriteForbiddenError", {
  path: Schema.String,
  kind: Schema.Literals(["invalid", "outside"]),
  reason: Schema.String,
}) {
  override get message() {
    return this.reason
  }
}

export const Content = Schema.Struct({
  uri: Schema.String,
  name: Schema.String.pipe(Schema.optional),
  content: Schema.String,
  encoding: Schema.Literals(["utf8", "base64"]),
  mime: Schema.String,
}).annotate({ identifier: "FileSystem.Content" })
export type Content = typeof Content.Type

export interface ListInput {
  readonly path?: string
}

export { FindInput, Write }

export const DEFAULT_SEARCH_LIMIT = 100
export const DEFAULT_SEARCH_TIMEOUT_MS = 30_000

export class GlobInput extends Schema.Class<GlobInput>("FileSystem.GlobInput")({
  pattern: Schema.String,
  path: Schema.optionalKey(RelativePath),
  hidden: Schema.optionalKey(Schema.Boolean),
  limit: Schema.optionalKey(PositiveInt),
}) {}

export class GrepInput extends Schema.Class<GrepInput>("FileSystem.GrepInput")({
  pattern: Schema.String,
  path: Schema.optionalKey(RelativePath),
  include: Schema.optionalKey(Schema.String),
  literal: Schema.optionalKey(Schema.Boolean),
  caseSensitive: Schema.optionalKey(Schema.Boolean),
  limit: Schema.optionalKey(PositiveInt),
}) {}

export const Event = FileSystem.Event

export interface File {
  readonly mime: string
  readonly size: number
  readonly mtime: Option.Option<Date>
  readonly stream: (options?: {
    readonly offset?: number
    readonly bytesToRead?: number
  }) => Stream.Stream<Uint8Array, PlatformError.PlatformError>
}

export interface Interface {
  readonly read: (input: ReadInput) => Effect.Effect<File, NotFoundError | UnavailableError>
  /** Fails with `NotFoundError` when the path is missing or is not a directory. */
  readonly list: (input?: ListInput) => Effect.Effect<Entry[], NotFoundError | UnavailableError>
  readonly find: (input: FindInput) => Effect.Effect<Entry[], UnavailableError>
  /** Writes a file inside the location or temporary staging directory, failing with `WriteForbiddenError` outside those boundaries. */
  readonly write: (input: WriteInput) => Effect.Effect<Write, WriteForbiddenError | UnavailableError>
}

export class Service extends Context.Service<Service, Interface>()("@opencode/FileSystem") {}

const UNAVAILABLE_MESSAGE = "Filesystem is not available in this environment (no execution plane)"

const mapMissing = <A>(
  effect: Effect.Effect<A, Environment.NotFound | Environment.WrongKind | Environment.Failed>,
  target: RelativePath,
): Effect.Effect<A, NotFoundError> =>
  effect.pipe(
    Effect.catchTags({
      "Environment.NotFound": () => Effect.fail(new NotFoundError({ path: target })),
      "Environment.WrongKind": () => Effect.fail(new NotFoundError({ path: target })),
      "Environment.Failed": Effect.die,
    }),
  )

const toStreamError = (target: string, cause: Environment.NotFound | Environment.WrongKind | Environment.Failed) =>
  PlatformError.systemError({
    _tag:
      cause._tag === "Environment.NotFound"
        ? "NotFound"
        : cause._tag === "Environment.WrongKind"
          ? "BadResource"
          : "Unknown",
    module: "FileSystem",
    method: "stream",
    pathOrDescriptor: target,
    cause,
  })

const baseLayer = Layer.effect(
  Service,
  Effect.gen(function* () {
    const environment = yield* Environment.Service
    const fs = yield* FSUtil.Service
    const global = Option.getOrUndefined(yield* Effect.serviceOption(Global.Service))
    const location = yield* Location.Service
    const search = yield* FileSystemSearch.Service
    const envPath = environment.path
    // A location with no execution plane cannot serve files; every other environment reports real
    // I/O failures through Environment.Failed, which stays a defect instead of a retryable 503.
    const unavailable = !environment.available

    const sameDir = (a: string, b: string) => FSUtil.contains(a, b, envPath) && FSUtil.contains(b, a, envPath)
    const isInvalidPath = (value: string) =>
      value.includes("\u0000") || (envPath === path.win32 && /^[A-Za-z]:(?![\\/])/.test(value))

    // Directories outside the server host do not live on the host filesystem,
    // so a host realpath probe at boot would consult the wrong filesystem and
    // block construction when no matching local directory exists. Host
    // placements keep boot realpath canonicalization and symlink containment;
    // remote reads enforce lexical containment while isolation lives at the
    // remote sandbox or worker boundary.
    const root = environment.local
      ? isInvalidPath(location.directory)
        ? yield* Effect.fail(
            new DirectoryNotFoundError({
              directory: location.directory,
              cause: new Error("Invalid location directory path"),
            }),
          )
        : yield* fs.realPath(location.directory).pipe(
            // Linux realpath succeeds on an unreadable directory, so probe readability and kind explicitly.
            Effect.tap((real) =>
              Effect.gen(function* () {
                yield* fs.access(real, { readable: true })
                const info = yield* fs.stat(real)
                if (info.type !== "Directory") {
                  return yield* Effect.fail(
                    PlatformError.systemError({
                      _tag: "NotFound",
                      module: "FileSystem",
                      method: "stat",
                      pathOrDescriptor: real,
                      cause: new Error("Location path is not a directory"),
                    }),
                  )
                }
              }),
            ),
            Effect.catch((cause): Effect.Effect<never, DirectoryNotFoundError | DirectoryAccessDeniedError> => {
              if (cause.reason._tag === "NotFound")
                return Effect.fail(new DirectoryNotFoundError({ directory: location.directory, cause }))
              if (FSUtil.isAccessDenied(cause))
                return Effect.fail(new DirectoryAccessDeniedError({ directory: location.directory, cause }))
              return Effect.die(cause)
            }),
          )
      : location.directory

    const tmpRoots = global?.tmp
      ? yield* Effect.gen(function* () {
          const lexical = envPath.resolve(global.tmp)
          if (!environment.local || !environment.files.realpath) return { lexical, canonical: lexical }
          const resolved = yield* canonicalize(environment.files, AbsolutePath.make(lexical), envPath).pipe(
            Effect.orElseSucceed(() => lexical),
          )
          return { lexical, canonical: resolved }
        })
      : undefined

    return Service.of({
      find: (input) =>
        unavailable ? Effect.fail(new UnavailableError({ message: UNAVAILABLE_MESSAGE })) : search.find(input),
      read: Effect.fn("FileSystem.read")(function* (input) {
        if (unavailable) return yield* new UnavailableError({ message: UNAVAILABLE_MESSAGE })
        if (isInvalidPath(input.path)) return yield* new NotFoundError({ path: input.path })
        const absolute = envPath.resolve(location.directory, input.path)
        if (!FSUtil.contains(location.directory, absolute, envPath))
          return yield* new NotFoundError({ path: input.path })
        const realpath = environment.local ? environment.files.realpath : undefined
        const target = realpath ? yield* mapMissing(realpath(absolute), input.path) : absolute
        if (realpath && !FSUtil.contains(root, target, envPath)) return yield* new NotFoundError({ path: input.path })
        // Zero-byte ranged read checks existence, file kind, size, and mtime without transferring file bytes
        // until the caller actually consumes stream().
        const probe = yield* mapMissing(environment.files.read(target, { offset: 0, length: 0 }), input.path)
        return {
          mime: FSUtil.mimeType(target),
          size: probe.info.size,
          mtime: probe.info.mtimeMs > 0 ? Option.some(new Date(probe.info.mtimeMs)) : Option.none(),
          stream: (options) =>
            Environment.stream(environment.files, target, options).pipe(
              Stream.mapError((cause) => toStreamError(target, cause)),
            ),
        } satisfies File
      }),
      list: Effect.fn("FileSystem.list")(function* (input = {}) {
        if (unavailable) return yield* new UnavailableError({ message: UNAVAILABLE_MESSAGE })
        if (input.path !== undefined && isInvalidPath(input.path))
          return yield* new NotFoundError({ path: RelativePath.make(input.path) })
        // Navigation can leave the cwd without activating another Location.
        const directory = envPath.resolve(location.directory, input.path ?? ".")
        const items = yield* mapMissing(environment.files.list(directory), RelativePath.make(input.path ?? "."))
        return items
          .flatMap((item) => {
            if (item.type !== "file" && item.type !== "directory") return []
            const absolute = envPath.join(directory, item.name)
            const relative = envPath.relative(location.directory, absolute) || "."
            return [
              Entry.make({
                path: RelativePath.make(relative + (item.type === "directory" ? envPath.sep : "")),
                type: item.type,
              }),
            ]
          })
          .sort((a, b) => (a.type === b.type ? a.path.localeCompare(b.path) : a.type === "directory" ? -1 : 1))
      }),
      // Write is confined to the active location or the server's temporary staging directory
      // (e.g. for prompt upload staging) so callers cannot overwrite unrelated projects or host files.
      write: Effect.fn("FileSystem.write")(function* (input) {
        if (unavailable) return yield* new UnavailableError({ message: UNAVAILABLE_MESSAGE })
        if (isInvalidPath(input.path)) {
          return yield* new WriteForbiddenError({
            path: input.path,
            kind: "invalid",
            reason: "Write path is invalid",
          })
        }
        const locationRoot = envPath.resolve(location.directory)
        const resolved = envPath.resolve(locationRoot, input.path)
        const inLocation = FSUtil.contains(locationRoot, resolved, envPath) && !sameDir(locationRoot, resolved)
        const inTmp =
          !inLocation &&
          tmpRoots !== undefined &&
          ((FSUtil.contains(tmpRoots.lexical, resolved, envPath) && !sameDir(tmpRoots.lexical, resolved)) ||
            (FSUtil.contains(tmpRoots.canonical, resolved, envPath) && !sameDir(tmpRoots.canonical, resolved)))
        if (!inLocation && !inTmp) {
          return yield* new WriteForbiddenError({
            path: input.path,
            kind: "outside",
            reason: `Write path is outside the active location and temporary staging directory: ${input.path}`,
          })
        }

        const writeTarget =
          environment.local && environment.files.realpath
            ? yield* Effect.gen(function* () {
                const canonicalTarget = yield* canonicalize(
                  environment.files,
                  AbsolutePath.make(resolved),
                  envPath,
                ).pipe(
                  Effect.mapError(
                    (error) =>
                      new WriteForbiddenError({
                        path: input.path,
                        kind: "invalid",
                        reason: error.cause instanceof Error ? error.cause.message : String(error.cause),
                      }),
                  ),
                )
                const allowed = inLocation
                  ? FSUtil.contains(root, canonicalTarget, envPath) && !sameDir(root, canonicalTarget)
                  : tmpRoots !== undefined &&
                    FSUtil.contains(tmpRoots.canonical, canonicalTarget, envPath) &&
                    !sameDir(tmpRoots.canonical, canonicalTarget)
                if (!allowed) {
                  return yield* new WriteForbiddenError({
                    path: input.path,
                    kind: "outside",
                    reason: `Write path escaped the authorized directory via symlink or junction: ${input.path}`,
                  })
                }
                return canonicalTarget
              })
            : resolved

        yield* environment.files.write(writeTarget, input.data).pipe(Effect.orDie)
        return Write.make({ path: AbsolutePath.make(writeTarget) })
      }),
    })
  }),
)

export const node = makeLocationNode({
  service: Service,
  layer: baseLayer,
  deps: [Environment.node, FSUtil.node, Global.node, Location.node, FileSystemSearch.node],
})

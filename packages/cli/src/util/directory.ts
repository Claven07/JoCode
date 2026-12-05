import { Effect, FileSystem } from "effect"
import { CliError } from "effect/cli"
import path from "node:path"
import { errorMessage } from "./error"

export type EnterDirectoryOptions = {
  readonly commandPath: ReadonlyArray<string>
  readonly allowCommandHelp?: boolean
}

/**
 * Validates that `target` is an accessible directory, switches `process.cwd()` to its
 * resolved path, and returns the resolved path. Never falls back to an unrelated directory.
 */
export const enterDirectory = Effect.fn("cli.enter-directory")(function* (
  target: string,
  options: EnterDirectoryOptions,
) {
  const trimmed = target.trim()
  if (!trimmed) {
    return yield* new CliError.ShowHelp({
      commandPath: [...options.commandPath],
      errors: [new CliError.ValidationError({ message: "Directory path cannot be empty" })],
    })
  }

  const resolved = path.resolve(trimmed)
  const fs = yield* FileSystem.FileSystem
  const statResult = yield* fs.stat(resolved).pipe(
    Effect.map((info) => ({ ok: true as const, isDirectory: info.type === "Directory" })),
    Effect.catch((cause) => Effect.succeed({ ok: false as const, error: cause })),
  )

  if (!statResult.ok || !statResult.isDirectory) {
    const message = options.allowCommandHelp
      ? `No directory or command named "${target}"`
      : statResult.ok
        ? `Not a directory: "${target}" (${resolved})`
        : `Directory not found or inaccessible "${target}" (${resolved}): ${errorMessage(statResult.error)}`
    return yield* new CliError.ShowHelp({
      commandPath: [...options.commandPath],
      errors: [new CliError.ValidationError({ message })],
    })
  }

  yield* Effect.try({
    try: () => process.chdir(resolved),
    catch: (cause) =>
      new CliError.ShowHelp({
        commandPath: [...options.commandPath],
        errors: [
          new CliError.ValidationError({
            message: `Cannot access directory "${target}" (${resolved}): ${errorMessage(cause)}`,
          }),
        ],
      }),
  })

  return resolved
})

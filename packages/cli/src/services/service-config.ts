import { Global } from "@jocode/util/global"
import { JOCODE_CHANNEL, JOCODE_VERSION } from "../version"
import { Hash } from "@jocode/util/hash"
import { Service } from "@jocode/client/effect/service"
import { Effect, FileSystem, Option, Result, Schedule, Schema } from "effect"
import { randomBytes } from "crypto"
import { EOL } from "os"
import path from "path"
import { selfCommand } from "../util/process"
import { RemoteTunnel } from "./remote-tunnel"

// The CLI's service configuration file, plus the Service.EnsureOptions binding that
// points the client package's service operations at this CLI: which
// registration file (by channel), which version, and how to spawn JoCode.

export const Info = Schema.Struct({
  // JoCode writes this into every config it saves. A file without it can hold settings an earlier build copied from
  // OpenCode, so only its preferences apply.
  createdBy: Schema.optional(Schema.Literal("jocode")),
  disabled: Schema.optional(Schema.Boolean),
  // Present when remote access is on. The route is generated, never user-set: the secret subdomain the service is
  // served on.
  remote: Schema.optional(Schema.Struct({ route: Schema.String })),
  // Set once the user has accepted exposing the service to the internet, or had remote access on before, so turning
  // remote access off and on again does not ask a second time.
  remoteAccepted: Schema.optional(Schema.Literal(true)),
  hostname: Schema.optional(Schema.String),
  port: Schema.optional(Schema.Int.check(Schema.isGreaterThanOrEqualTo(1), Schema.isLessThanOrEqualTo(65_535))),
  password: Schema.optional(Schema.String),
  cors: Schema.optional(Schema.Array(Schema.String)),
  env: Schema.optional(Schema.Record(Schema.String, Schema.String)),
})
export type Info = typeof Info.Type

export class InvalidError extends Schema.TaggedError<InvalidError>()("ServiceConfig.InvalidError", {
  path: Schema.String,
  issue: Schema.String,
}) {
  override get message() {
    return `Invalid service config at ${this.path}: ${this.issue}`
  }
}

const keys = ["disabled", "remote", "hostname", "port", "password", "cors", "env"] as const
type Key = (typeof keys)[number]

const decodeInfo = Schema.decodeUnknownResult(Schema.fromJsonString(Info))
// Earlier builds stored remote access as a boolean.
const decodeLegacy = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ ...Info.fields, remote: Schema.Boolean })),
)
// The settings that may come from a file JoCode did not write: none of them grants access, exposes the service or
// holds a secret.
const decodePreferences = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ disabled: Info.fields.disabled, port: Info.fields.port })),
)
const decodeKeys = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown)))
const decodeRegistration = Schema.decodeUnknownEffect(Schema.fromJsonString(Service.Info))

export function filename(channel = JOCODE_CHANNEL) {
  if (channel === "latest" || channel === "dev" || channel === "beta" || channel === "next") return "service.json"
  return `service-${channel.replace(/[^a-zA-Z0-9._-]/g, "-")}.json`
}

export function defaultPort(channel = JOCODE_CHANNEL, platform = process.platform) {
  const port = channelPort(channel)
  // Windows hands out 0xC000-0xFFFF for outgoing connections, Hyper-V and WinNAT reserve blocks of that range at boot,
  // and WSL mirrored networking reserves a 4096-port block that usually covers 44620-48715. A reserved port fails as in
  // use while nothing listens on it. Moving into the 0x7000 block, below 32768, avoids all of them and keeps the low
  // 12 bits: 0xC0DE becomes 0x70DE.
  if (platform === "win32" && port >= 0x8000) return 0x7000 | (port & 0xfff)
  return port
}

function channelPort(channel: string) {
  if (channel === "latest" || channel === "dev" || channel === "beta" || channel === "next") return 0xc0de
  if (channel === "local") return 0xc0df
  return 10_000 + (Number.parseInt(Hash.fast(channel).slice(0, 8), 16) % 50_000)
}

export function legacyFilename(channel = JOCODE_CHANNEL) {
  if (channel === "latest" || channel === "local") return
  return `service-${Hash.fast(channel)}.json`
}

export function versionBelongsToChannel(
  version: string | undefined,
  channel = JOCODE_CHANNEL,
  installedVersion = JOCODE_VERSION,
) {
  if (version === undefined) return false
  if (version === installedVersion) return true
  const prefix = `0.0.0-${channel}-`
  if (!version.startsWith(prefix)) return false
  return /^\d+(?:\.\d+)?$/.test(version.slice(prefix.length))
}

export const migrateRegistration = Effect.fnUntraced(function* (
  legacy: string,
  file: string,
  channel = JOCODE_CHANNEL,
  installedVersion = JOCODE_VERSION,
) {
  const fs = yield* FileSystem.FileSystem
  const text = yield* fs.readFileString(legacy).pipe(Effect.option)
  if (Option.isNone(text)) return
  const registration = yield* decodeRegistration(text.value).pipe(Effect.option)
  if (Option.isNone(registration)) return
  if (!versionBelongsToChannel(registration.value.version, channel, installedVersion)) return
  yield* fs.writeFileString(file, text.value, { flag: "wx", mode: 0o600 }).pipe(Effect.ignore)
})

export const migrateConfig = Effect.fnUntraced(function* (legacy: string, file: string) {
  const fs = yield* FileSystem.FileSystem
  const text = yield* fs.readFileString(legacy).pipe(Effect.option)
  if (Option.isNone(text)) return
  const preferences = decodePreferences(text.value)
  if (Option.isNone(preferences) || Object.keys(preferences.value).length === 0) return
  yield* fs.writeFileString(file, serialize(preferences.value), { flag: "wx", mode: 0o600 }).pipe(Effect.ignore)
})

function serialize(value: Info) {
  return JSON.stringify({ createdBy: "jocode", ...value }, null, 2) + "\n"
}

function configKey(key: string): Key {
  const found = keys.find((candidate) => candidate === key)
  if (found !== undefined) return found
  throw new Error(`Unknown service config key: ${key}`)
}

const paths = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const global = yield* Global.Service
  const name = filename()
  const legacy = legacyFilename()
  const file = path.join(global.state, name)
  return {
    fs,
    file,
    // First found wins. After JoCode's own directory come this channel's files from before the rename, current name
    // first. Another channel's file is never taken, because it carries that channel's port, password and remote route.
    legacyConfigFiles: [
      ...(legacy ? [path.join(global.config, legacy)] : []),
      ...(global.legacyConfig ? [path.join(global.legacyConfig, name)] : []),
      ...(global.legacyConfig && legacy ? [path.join(global.legacyConfig, legacy)] : []),
    ].filter((candidate) => candidate !== path.join(global.config, name)),
    // Only JoCode's own earlier filenames. A registration in the former `opencode` state directory can be a running
    // upstream OpenCode service of the same version, which JoCode must not adopt or stop.
    legacyRegistrationFiles: [
      ...(legacy ? [path.join(global.state, legacy)] : []),
      ...(name !== "service.json" && JOCODE_CHANNEL !== "local" ? [path.join(global.state, "service.json")] : []),
    ],
    configFile: path.join(global.config, name),
  }
})

// Clients find the service at its registration under XDG_STATE_HOME. A saved value would move the
// registration away from them, and children of the service (tool shells, a relaunched Desktop) would
// look for it in the wrong place, so the service keeps the state directory it was launched with.
export function processEnv(env: Info["env"]) {
  if (env === undefined) return undefined
  const { XDG_STATE_HOME: _state, ...rest } = env
  return rest
}

export const registrationFile = Effect.fnUntraced(function* () {
  const { file, legacyRegistrationFiles } = yield* paths
  yield* Effect.forEach([...new Set(legacyRegistrationFiles)], (legacy) => migrateRegistration(legacy, file))
  return file
})

export const options = Effect.fnUntraced(function* (input: { readonly checkVersion?: boolean } = {}) {
  return {
    file: yield* registrationFile(),
    version: input.checkVersion ? JOCODE_VERSION : undefined,
    env: processEnv((yield* read()).env),
    command: [...selfCommand(), "serve", "--service"],
  }
})

export const read = Effect.fn("cli.service-config.read")(function* () {
  const { fs, configFile, legacyConfigFiles } = yield* paths
  yield* Effect.forEach([...new Set(legacyConfigFiles)], (legacy) => migrateConfig(legacy, configFile))
  const text = yield* fs.readFileString(configFile).pipe(
    Effect.catchIf(
      (error) => error.reason._tag === "NotFound",
      () => Effect.undefined,
    ),
  )
  if (text === undefined) return {} satisfies Info
  const info = decodeInfo(text, { errors: "all" })
  if (Result.isSuccess(info)) {
    const { createdBy, ...settings } = info.success
    return createdBy === "jocode" ? (settings satisfies Info) : yield* discardUnverified(text)
  }
  const legacy = decodeLegacy(text)
  if (Option.isNone(legacy)) {
    return yield* new InvalidError({ path: configFile, issue: info.failure.message })
  }
  const { createdBy, remote: enabled, ...rest } = legacy.value
  if (createdBy !== "jocode") return yield* discardUnverified(text)
  // Repair the file in place so every reader sees the same route.
  const repaired: Info = enabled ? { ...rest, remote: { route: route() } } : rest
  yield* write(repaired)
  return repaired
})

// Continues with the file's preferences alone, so settings copied from OpenCode never turn on remote access, bind
// another address or supply a password. When anything is left out, the original is kept beside the config.
const discardUnverified = Effect.fnUntraced(function* (text: string) {
  const { fs, configFile } = yield* paths
  const preferences: Info = Option.getOrElse(decodePreferences(text), () => ({}))
  const ignored = Object.keys(Option.getOrElse(decodeKeys(text), () => ({}))).filter(
    (key) => key !== "disabled" && key !== "port",
  )
  if (ignored.length === 0) {
    yield* write(preferences)
    return preferences
  }
  const backup = `${configFile}.unverified-${Date.now()}`
  yield* fs.writeFileString(backup, text, { flag: "wx", mode: 0o600 })
  yield* write(preferences)
  const notice = `ignored unverified service settings (${ignored.join(", ")})`
  yield* Effect.logWarning(notice, { backup })
  process.stderr.write(
    `Warning: ${notice}. The original is saved at ${backup}. ` +
      `Set them again with "jocode service set" if you need them.${EOL}`,
  )
  return preferences
})

// 64 random bits as 16 hex characters, a valid DNS label.
function route() {
  return randomBytes(8).toString("hex")
}

const write = Effect.fn("cli.service-config.write")(function* (value: Info) {
  const { fs, configFile } = yield* paths
  const temp = configFile + "." + process.pid + ".tmp"
  yield* fs.makeDirectory(path.dirname(configFile), { recursive: true })
  yield* fs.writeFileString(temp, serialize(value), { mode: 0o600 })
  yield* fs.rename(temp, configFile).pipe(Effect.retry({ times: 20, schedule: Schedule.spaced("10 millis") }))
})

export const password = Effect.fn("cli.service-config.password")(function* (value?: string) {
  const existing = yield* read()
  if (value === undefined && existing.password) return existing.password
  const next = value ?? randomBytes(32).toString("base64url")

  // Keep one private credential across server restarts so discovered clients
  // can reconnect without exposing a password flag or environment variable.
  yield* write({ ...existing, password: next })
  return next
})

export const acceptRemote = Effect.fn("cli.service-config.accept-remote")(function* () {
  yield* write({ ...(yield* read()), remoteAccepted: true })
})

// Disabling forgets the address, so enabling again issues a new unguessable one. Having had it on counts as
// accepting remote access.
const disableRemote = Effect.fnUntraced(function* () {
  const { remote, ...next } = yield* read()
  yield* write(remote === undefined ? next : { ...next, remoteAccepted: true })
})

// Turns remote access on and returns its route, created once and kept so the remote URL survives restarts.
export const remote = Effect.fn("cli.service-config.remote")(function* () {
  const existing = yield* read()
  if (existing.remote) return existing.remote.route
  const next = route()
  yield* write({ ...existing, remote: { route: next } })
  return next
})

export const get = Effect.fn("cli.service-config.get")(function* (key?: string, name?: string) {
  if (key === undefined) {
    const { password: _password, ...safe } = yield* read()
    // The route is as sensitive as the password: it is the unguessable half of the remote address.
    return JSON.stringify(safe.remote === undefined ? safe : { ...safe, remote: {} }, null, 2)
  }
  const selected = configKey(key)
  if (selected !== "env" && name !== undefined) throw new Error(`Usage: jocode service get ${selected}`)
  switch (selected) {
    case "disabled": {
      return String((yield* read()).disabled ?? false)
    }
    case "remote": {
      return String((yield* read()).remote !== undefined)
    }
    case "hostname": {
      return (yield* read()).hostname ?? ""
    }
    case "port": {
      const port = (yield* read()).port
      return port === undefined ? "" : String(port)
    }
    case "password": {
      return yield* password()
    }
    case "cors": {
      return JSON.stringify((yield* read()).cors ?? [], null, 2)
    }
    case "env": {
      const env = (yield* read()).env ?? {}
      return name === undefined ? JSON.stringify(env, null, 2) : (env[name] ?? "")
    }
  }
})

export const set = Effect.fn("cli.service-config.set")(function* (key: string, value: string, nestedValue?: string) {
  const selected = configKey(key)
  if (selected !== "env" && nestedValue !== undefined)
    throw new Error(`Usage: jocode service set ${selected} <value>`)
  switch (selected) {
    case "disabled": {
      if (value !== "true" && value !== "false") throw new Error("Disabled must be true or false")
      if (value === "true") yield* Service.stop(yield* options())
      yield* write({ ...(yield* read()), disabled: value === "true" })
      return
    }
    case "remote": {
      if (value !== "true" && value !== "false") throw new Error("Remote must be true or false")
      const stopOptions = yield* options()
      // A tunnel that cannot be created leaves remote access off instead of a service that keeps retrying.
      if (value === "true") yield* RemoteTunnel.ensure()
      yield* Service.stop(stopOptions)
      if (value === "true") {
        yield* remote()
        return
      }
      yield* disableRemote()
      return
    }
    case "hostname": {
      yield* Service.stop(yield* options())
      yield* write({ ...(yield* read()), hostname: value })
      return
    }
    case "port": {
      const port = Number(value)
      if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new Error("Port must be between 1 and 65535")
      yield* Service.stop(yield* options())
      yield* write({ ...(yield* read()), port })
      return
    }
    case "password": {
      yield* Service.stop(yield* options())
      yield* password(value)
      return
    }
    case "env": {
      if (nestedValue === undefined) throw new Error("Usage: jocode service set env <key> <value>")
      yield* Service.stop(yield* options())
      const existing = yield* read()
      yield* write({ ...existing, env: { ...existing.env, [value]: nestedValue } })
      return
    }
    case "cors": {
      const cors = value.split(",").map((origin) => origin.trim())
      if (
        cors.some((origin) => {
          const url = URL.parse(origin)
          return !url || (url.protocol !== "http:" && url.protocol !== "https:") || url.origin !== origin
        })
      )
        throw new Error("CORS must be a comma-separated list of HTTP(S) origins without paths or trailing slashes")
      yield* Service.stop(yield* options())
      yield* write({ ...(yield* read()), cors })
      return
    }
  }
})

export const unset = Effect.fn("cli.service-config.unset")(function* (key: string, name?: string) {
  const selected = configKey(key)
  if (selected !== "env" && name !== undefined) throw new Error(`Usage: jocode service unset ${selected}`)
  switch (selected) {
    case "disabled": {
      const { disabled: _disabled, ...next } = yield* read()
      yield* write(next)
      return
    }
    case "remote": {
      yield* Service.stop(yield* options())
      yield* disableRemote()
      return
    }
    case "hostname": {
      yield* Service.stop(yield* options())
      const { hostname: _hostname, ...next } = yield* read()
      yield* write(next)
      return
    }
    case "port": {
      yield* Service.stop(yield* options())
      const { port: _port, ...next } = yield* read()
      yield* write(next)
      return
    }
    case "password": {
      yield* Service.stop(yield* options())
      const { password: _password, ...next } = yield* read()
      yield* write(next)
      return
    }
    case "env": {
      if (name === undefined) throw new Error("Usage: jocode service unset env <key>")
      yield* Service.stop(yield* options())
      const existing = yield* read()
      const { [name]: _removed, ...env } = existing.env ?? {}
      const { env: _existingEnv, ...rest } = existing
      yield* write(Object.keys(env).length === 0 ? rest : { ...rest, env })
      return
    }
    case "cors": {
      yield* Service.stop(yield* options())
      const { cors: _cors, ...next } = yield* read()
      yield* write(next)
      return
    }
  }
})

export * as ServiceConfig from "./service-config"

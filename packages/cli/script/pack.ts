#!/usr/bin/env bun
import { $ } from "bun"
import pkg from "../package.json"
import { Script } from "@jocode/script"
import { assertPtyHelper } from "@jocode/script/notices"
import { archiveDir, npmDir } from "@jocode/script/pack"
import { existsSync } from "fs"
import { chmod, copyFile, mkdir, rm, utimes } from "node:fs/promises"
import path from "node:path"

// Packs the built CLI (dist/) into npm tarballs in dist/npm and standalone archives in dist/archives at
// the repository root. The release workflow signs the macOS and Windows packages and archives afterwards.
const dir = path.resolve(import.meta.dir, "..")
const root = path.join(dir, "dist")
const license = path.resolve(dir, "../../LICENSE")
const legalFiles = ["LICENSE", "THIRD_PARTY_NOTICES.txt"]
process.chdir(dir)
await mkdir(npmDir, { recursive: true })
await mkdir(archiveDir, { recursive: true })

await packDistribution({
  root,
  name: pkg.name,
  command: "jocode",
  legacyCommands: ["opencode", "opencode2"],
  binary: "jocode",
  packagePrefix: "@jocode/cli-",
  archive: (target) => target.startsWith("linux-"),
})
if (existsSync(path.join(root, "node"))) {
  await packDistribution({
    root: path.join(root, "node"),
    name: "@jocode/cli-node",
    command: "jocode-node",
    legacyCommands: ["opencode2-node"],
    binary: "jocode-node",
    packagePrefix: "@jocode/cli-node-",
    archive: () => true,
  })
}

async function packDistribution(input: {
  root: string
  name: string
  command: string
  legacyCommands?: string[]
  binary: string
  packagePrefix: string
  archive: (target: string) => boolean
}) {
  const binaries: Record<string, string> = {}
  for (const filepath of new Bun.Glob("*/package.json").scanSync({ cwd: input.root })) {
    const item = await Bun.file(`${input.root}/${filepath}`).json()
    if (!item.name.startsWith(input.packagePrefix)) continue
    binaries[item.name] = item.version
  }
  console.log(input.name, "binaries", binaries)
  const versions = new Set(Object.values(binaries))
  if (versions.size > 1) throw new Error(`Binary package versions do not match for ${input.name}`)
  const version = versions.values().next().value
  if (!version) throw new Error(`No binary packages found for ${input.name}`)
  if (version !== Script.version) throw new Error(`Expected ${Script.version}, got ${version} for ${input.name}`)

  await $`mkdir -p ${input.root}/${input.name}/bin`
  await $`cp ./script/postinstall.mjs ${input.root}/${input.name}/postinstall.mjs`
  await copyFile(license, `${input.root}/${input.name}/LICENSE`)
  await Bun.file(`${input.root}/${input.name}/bin/${input.command}.exe`).write(
    [
      `echo "Error: ${input.name}'s postinstall script was not run." >&2`,
      'echo "" >&2',
      'echo "This occurs when installation scripts are disabled." >&2',
      'echo "Run the package postinstall script or reinstall with scripts enabled." >&2',
      "exit 1",
      "",
    ].join("\n"),
  )
  await Bun.file(`${input.root}/${input.name}/package.json`).write(
    JSON.stringify(
      {
        name: input.name,
        bin: {
          [input.command]: `./bin/${input.command}.exe`,
          ...Object.fromEntries((input.legacyCommands ?? []).map((name) => [name, `./bin/${input.command}.exe`])),
        },
        ...(input.command !== input.binary ? { jocodeSourceBinary: input.binary } : {}),
        scripts: { postinstall: "node ./postinstall.mjs" },
        version,
        license: pkg.license,
        repository: { type: "git", url: "git+https://github.com/Claven07/JoCode.git" },
        os: ["darwin", "linux", "win32"],
        cpu: ["arm64", "x64"],
        optionalDependencies: binaries,
      },
      null,
      2,
    ),
  )

  const directories = Object.keys(binaries).map((name) => `${input.root}/${name.replace("@jocode/", "")}`)
  // Every binary package is checked before the first is packed, so a refused build leaves no partial set.
  for (const directory of directories) {
    if (!legalFiles.every((file) => existsSync(path.join(directory, file))))
      throw new Error(`${directory} lacks ${legalFiles.join(" or ")}; build it with the current build scripts`)
    if (path.basename(directory).includes("-windows-"))
      assertPtyHelper(directory, await Bun.file(path.join(directory, "THIRD_PARTY_NOTICES.txt")).text())
  }
  await Promise.all(directories.map((directory) => pack(directory)))
  await pack(`${input.root}/${input.name}`)
  await Promise.all(
    Object.keys(binaries)
      .map((name) => name.slice(input.packagePrefix.length))
      .filter(input.archive)
      .map((target) =>
        archive(path.join(input.root, `${input.packagePrefix.replace("@jocode/", "")}${target}`), target, input.binary),
      ),
  )
}

async function pack(directory: string) {
  if (process.platform !== "win32") await $`chmod -R 755 .`.cwd(directory)
  await $`bun pm pack --destination ${npmDir}`.cwd(directory)
}

async function archive(directory: string, target: string, binary: string) {
  const executable = `${binary}${target.startsWith("windows-") ? ".exe" : ""}`
  const source = path.join(directory, "bin", executable)
  if (!(await Bun.file(source).exists()) || !Bun.file(source).size) throw new Error(`Missing binary: ${source}`)
  // GitHub artifact downloads lose execute bits. Fixed timestamps make retries reproducible.
  await chmod(source, 0o755)
  await Promise.all(
    [source, ...legalFiles.map((file) => path.join(directory, file))].map((file) =>
      utimes(file, new Date("1980-01-01T00:00:00Z"), new Date("1980-01-01T00:00:00Z")),
    ),
  )
  const extension = target.startsWith("linux-") ? "tar.gz" : "zip"
  const output = path.join(archiveDir, `${binary}-${target}.${extension}`)
  await rm(output, { force: true })
  // The executable sits at the archive's root, next to its license and third-party notices.
  if (extension === "tar.gz") {
    await $`tar --mtime=@0 --owner=0 --group=0 --numeric-owner -czf ${output} -C ${directory} ${legalFiles} -C bin ${executable}`
  }
  if (extension === "zip") await $`zip -X -q -j ${output} ${`bin/${executable}`} ${legalFiles}`.cwd(directory)
  return output
}

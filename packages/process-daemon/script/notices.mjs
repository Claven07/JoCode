#!/usr/bin/env node
// Writes THIRD_PARTY_NOTICES.txt for the jocode-pty binaries: the Rust crates in Cargo.lock, the Rust standard
// library, and Ghostty with the Zig packages libghostty-vt links. Rerun after changing Cargo.lock,
// rust-toolchain.toml or ghostty-revision (packages/script/test/notices.test.ts checks that they match), with
// cargo on PATH and GHOSTTY_SOURCE_DIR pointing at the pinned checkout after `zig build --fetch=all`.
import { execFileSync } from "node:child_process"
import { readdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL("..", import.meta.url))
const licenses = path.join(root, "script", "licenses")
const ghostty = process.env.GHOSTTY_SOURCE_DIR
if (!ghostty) throw new Error("Set GHOSTTY_SOURCE_DIR to the Ghostty checkout the helper is built from")

const revision = (await readFile(path.join(root, "ghostty-revision"), "utf8")).trim()
const head = run("git", ["-C", ghostty, "rev-parse", "HEAD"]).trim()
if (head !== revision) throw new Error(`GHOSTTY_SOURCE_DIR is at ${head}, not ghostty-revision ${revision}`)
const toolchain = (await readFile(path.join(root, "rust-toolchain.toml"), "utf8")).match(/channel\s*=\s*"([^"]+)"/)[1]

// The crates compiled into a released binary, over the targets npm-packages.mjs publishes. Cargo.lock also holds
// dev-dependencies and platform crates that no release links; those are only listed by name.
const releaseTargets = [
  "aarch64-apple-darwin",
  "x86_64-apple-darwin",
  "aarch64-unknown-linux-gnu",
  "aarch64-unknown-linux-musl",
  "x86_64-unknown-linux-gnu",
  "x86_64-unknown-linux-musl",
  "aarch64-pc-windows-msvc",
  "x86_64-pc-windows-msvc",
]
const locked = new Map()
const linkedIds = new Set()
for (const target of releaseTargets) {
  const metadata = JSON.parse(
    run("cargo", [
      "metadata",
      "--locked",
      "--format-version",
      "1",
      "--manifest-path",
      path.join(root, "Cargo.toml"),
      "--filter-platform",
      target,
    ]),
  )
  metadata.packages.forEach((item) => locked.set(item.id, item))
  const nodes = new Map(metadata.resolve.nodes.map((node) => [node.id, node]))
  const queue = [metadata.resolve.root]
  while (queue.length) {
    const id = queue.pop()
    if (linkedIds.has(`${target} ${id}`)) continue
    linkedIds.add(`${target} ${id}`)
    linkedIds.add(id)
    queue.push(
      ...nodes
        .get(id)
        .deps.filter((dep) => dep.dep_kinds.some((kind) => kind.kind === null))
        .map((dep) => dep.pkg),
    )
  }
}
const byName = (a, b) => (`${a.name} ${a.version}` < `${b.name} ${b.version}` ? -1 : 1)
const crates = [...locked.values()]
  .filter((item) => item.name !== "jocode-pty" && linkedIds.has(item.id))
  .toSorted(byName)
const unlinked = [...(await lockedCrates())].filter(
  (name) => !name.startsWith("jocode-pty ") && !crates.some((item) => `${item.name} ${item.version}` === name),
)
const crateTexts = await Promise.all(
  crates.map(async (item) => {
    const directory = path.dirname(item.manifest_path)
    const files = (await readdir(directory)).filter((file) => /^(licen[cs]e|copying|notice|unlicense)/i.test(file))
    if (files.length === 0) throw new Error(`${item.name} ${item.version} ships no license file`)
    return {
      name: `${item.name} ${item.version}`,
      license: item.license,
      texts: await Promise.all(files.toSorted().map((file) => text(path.join(directory, file)))),
    }
  }),
)

const zon = await readFile(path.join(ghostty, "build.zig.zon"), "utf8")
const highwayZon = await readFile(path.join(ghostty, "pkg", "highway", "build.zig.zon"), "utf8")
const zigPackage = (hash) => path.join(ghostty, "zig-pkg", hash)
const simdutfHeader = await text(path.join(ghostty, "pkg", "simdutf", "vendor", "simdutf.h"))
const pytorchNotice = simdutfHeader.match(/\/\* From\s+https:\/\/github\.com\/endorno\/pytorch[\s\S]*?\*\//)
if (!pytorchNotice) throw new Error("simdutf.h no longer carries the notice this script copies")

const sysroot = run("rustc", ["--print", "sysroot"]).trim()
const standardLibrary = htmlToText(
  await readFile(path.join(sysroot, "share", "doc", "rust", "COPYRIGHT-library.html"), "utf8"),
)

const linked = [
  { name: "Ghostty (libghostty-vt)", license: "MIT", texts: [await text(path.join(ghostty, "LICENSE"))] },
  {
    name: "Highway",
    license: "Apache-2.0 OR BSD-3-Clause",
    texts: [await text(path.join(zigPackage(highwayZon.match(/\.hash = "(N-V-[^"]+)"/)[1]), "LICENSE"))],
  },
  {
    name: "simdutf",
    license: "MIT OR Apache-2.0, with BSD-3-Clause portions",
    texts: [await text(path.join(licenses, "simdutf-mit.txt")), pytorchNotice[0]],
  },
  {
    name: "uucode",
    license: "MIT, with Unicode-3.0 data and Bjoern Hoehrmann's MIT decoder",
    texts: [
      await text(path.join(zigPackage(zon.match(/\.hash = "(uucode-[^"]+)"/)[1]), "LICENSE.md")),
      await text(path.join(licenses, "uucode-unicode.txt")),
      await text(path.join(licenses, "uucode-hoehrmann.txt")),
    ],
  },
]

const texts = new Map()
for (const component of [...linked, ...crateTexts])
  for (const body of component.texts) texts.set(body, [...(texts.get(body) ?? []), component.name])

await writeFile(
  path.join(root, "THIRD_PARTY_NOTICES.txt"),
  [
    "jocode-pty - Third-Party Notices",
    "=".repeat(80),
    "",
    `The jocode-pty binaries statically link Ghostty ${revision}, the Zig packages it uses,`,
    `the Rust ${toolchain} standard library and the Rust crates locked in Cargo.lock.`,
    "",
    "=".repeat(80),
    "Components",
    "=".repeat(80),
    "",
    `Rust ${toolchain} standard library: MIT OR Apache-2.0 (notices at the end)`,
    ...[...linked, ...crateTexts].map((component) => `${component.name}: ${component.license}`),
    "",
    "Also locked in Cargo.lock, but not compiled into any released binary:",
    unlinked.join(", "),
    "",
    "=".repeat(80),
    "License texts",
    "=".repeat(80),
    ...[...texts].flatMap(([body, names]) => [
      "",
      "-".repeat(80),
      `Applies to: ${names.join(", ")}`,
      "-".repeat(80),
      body,
    ]),
    "",
    "=".repeat(80),
    `Rust ${toolchain} standard library`,
    "=".repeat(80),
    "",
    standardLibrary,
    "",
  ].join("\n"),
)
console.log(`Wrote THIRD_PARTY_NOTICES.txt for ${crates.length} crates and ${linked.length} linked libraries`)

function run(command, args) {
  return execFileSync(command, args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
}

async function lockedCrates() {
  const lock = (await readFile(path.join(root, "Cargo.lock"), "utf8")).replaceAll("\r\n", "\n")
  return [...lock.matchAll(/^name = "([^"]+)"\nversion = "([^"]+)"$/gm)].map((match) => `${match[1]} ${match[2]}`)
}

async function text(file) {
  return (await readFile(file, "utf8"))
    .replace(/^\uFEFF/, "")
    .replaceAll("\r\n", "\n")
    .replace(/[ \t]+$/gm, "")
    .trim()
}

function htmlToText(html) {
  const entities = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'", nbsp: " " }
  return html
    .replaceAll("\r\n", "\n")
    .replace(/<(head|script|style)[\s\S]*?<\/\1>/g, "")
    .replace(/<\/(p|div|h[1-6]|li|ul|pre)>|<br\s*\/?>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity) => {
      if (entity.startsWith("#x")) return String.fromCodePoint(Number.parseInt(entity.slice(2), 16))
      if (entity.startsWith("#")) return String.fromCodePoint(Number(entity.slice(1)))
      return entities[entity] ?? match
    })
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

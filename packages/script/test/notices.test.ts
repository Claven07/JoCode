import { afterEach, describe, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import {
  asarNotices,
  assertPtyHelper,
  jocodePtyHelper,
  packageNotices,
  renderNotices,
  webUiNotices,
} from "../src/notices"

const root = path.resolve(import.meta.dir, "../../..")
const cleanup: string[] = []

afterEach(async () => {
  await Promise.all(cleanup.splice(0).map((directory) => rm(directory, { recursive: true, force: true })))
})

async function temporary() {
  const directory = await mkdtemp(path.join(tmpdir(), "jocode-notices-"))
  cleanup.push(directory)
  return directory
}

async function installed(directory: string, name: string, files: Record<string, string>) {
  const target = path.join(directory, "node_modules", name)
  await Bun.write(path.join(target, "package.json"), JSON.stringify({ name, version: "1.0.0", license: "MIT" }))
  await Promise.all(Object.entries(files).map(([file, text]) => Bun.write(path.join(target, file), text)))
  return path.join(target, "index.js")
}

/** Writes an Electron asar archive: two Chromium pickles around the JSON header, then the file contents. */
async function asar(file: string, contents: Record<string, string>, unpacked: Record<string, string> = {}) {
  type Entry = { files: Record<string, Entry> } | { size: number; offset?: string; unpacked?: boolean }
  const header: { files: Record<string, Entry> } = { files: {} }
  let offset = 0
  const add = (name: string, entry: Entry) => {
    const parts = name.split("/")
    const directory = parts.slice(0, -1).reduce((node, part) => {
      const next = (node.files[part] ??= { files: {} })
      if (!("files" in next)) throw new Error(`${part} is a file`)
      return next
    }, header)
    directory.files[parts.at(-1)!] = entry
  }
  for (const [name, text] of Object.entries(contents)) {
    add(name, { size: Buffer.byteLength(text), offset: String(offset) })
    offset += Buffer.byteLength(text)
  }
  for (const [name, text] of Object.entries(unpacked)) {
    add(name, { size: Buffer.byteLength(text), unpacked: true })
    await Bun.write(path.join(`${file}.unpacked`, name), text)
  }
  const json = Buffer.from(JSON.stringify(header))
  const padded = Buffer.alloc(Math.ceil(json.length / 4) * 4)
  json.copy(padded)
  const prefix = Buffer.alloc(16)
  prefix.writeUInt32LE(4, 0)
  prefix.writeUInt32LE(padded.length + 8, 4)
  prefix.writeUInt32LE(padded.length + 4, 8)
  prefix.writeUInt32LE(json.length, 12)
  await Bun.write(file, Buffer.concat([prefix, padded, Buffer.from(Object.values(contents).join(""))]))
}

describe("third-party notices", () => {
  test("collects each bundled package's license and notice files, and fails on one with no license", async () => {
    const directory = await temporary()
    const licensed = await installed(directory, "@scope/licensed", {
      "LICENSE-MIT": "Copyright (c) Licensed",
      NOTICE: "Licensed NOTICE",
      "README.md": "not a license",
    })

    expect(await packageNotices([`${licensed}?v=1`])).toEqual([
      { name: "@scope/licensed 1.0.0", license: "MIT", texts: ["Copyright (c) Licensed", "Licensed NOTICE"] },
    ])
    await expect(packageNotices([await installed(directory, "bare", { NOTICE: "only a notice" })])).rejects.toThrow(
      "No license text for bare@1.0.0",
    )
  })

  test("accepts every platform of the native bindings, which publish no license file", async () => {
    const directory = await temporary()
    const names = ["@ff-labs/fff-bin-linux-x64-musl", "@number0/iroh-linux-arm64-musl", "@yuuang/ffi-rs-linux-x64-musl"]

    const notices = await packageNotices(await Promise.all(names.map((name) => installed(directory, name, {}))))

    expect(notices.map((notice) => notice.name)).toEqual(names.map((name) => `${name} 1.0.0`))
  })

  test("adds the grammars OpenTUI compiles in", async () => {
    const names = (await packageNotices([path.join(root, "packages/cli/node_modules/@opentui/core/package.json")])).map(
      (notice) => notice.name,
    )

    expect(names).toContain("tree-sitter-typescript")
    expect(names).toContain("nvim-treesitter highlight queries")
  })

  test("reads licenses from a packaged app.asar, including unpacked files", async () => {
    const archive = path.join(await temporary(), "app.asar")
    await asar(
      archive,
      {
        "node_modules/inside/package.json": JSON.stringify({ name: "inside", version: "2.0.0", license: "ISC" }),
        "node_modules/inside/LICENSE": "Inside license",
        "out/index.js": "",
      },
      {
        "node_modules/native/package.json": JSON.stringify({ name: "native", version: "3.0.0", license: "MIT" }),
        "node_modules/native/LICENSE": "Native license",
      },
    )

    expect(await asarNotices(archive)).toEqual([
      { name: "inside 2.0.0", license: "ISC", texts: ["Inside license"] },
      { name: "native 3.0.0", license: "MIT", texts: ["Native license"] },
    ])
  })

  test("web UI notices include the app's fonts and crates and what stylesheets and the service worker pull in", async () => {
    const list = path.join(await temporary(), "modules.txt")
    await Bun.write(list, path.join(root, "packages/app/node_modules/solid-js/dist/solid.js"))

    const names = (await webUiNotices(list)).map((notice) => notice.name.replace(/ \d.*$/, ""))

    for (const name of [
      "solid-js",
      "OpenMono",
      "Inter (Office preview fonts)",
      "tailwindcss",
      "tw-animate-css",
      "katex",
    ])
      expect(names).toContain(name)
    expect(names).toContain("workbox-precaching")
    expect(names.some((name) => name.endsWith("(BetterOffice engine crate)") || name === "adler2")).toBe(true)
  })

  test("refuses to package a Windows build without the PTY helper", async () => {
    const notices = (components: readonly { name: string; license: string; texts: string[] }[]) =>
      renderNotices("jocode windows-x64", components)
    const missing = await notices([])
    expect(() => assertPtyHelper("cli-windows-x64", missing)).toThrow("does not embed jocode-pty")
    const embedded = await notices([{ name: jocodePtyHelper.name, license: "MIT", texts: ["MIT text"] }])
    expect(() => assertPtyHelper("cli-windows-x64", embedded)).not.toThrow()
  })
  test("keeps both MIT copyright lines first and prints each distinct text once", async () => {
    const text = await renderNotices("test", [
      { name: "b", license: "MIT", texts: ["Shared text"] },
      { name: "a", license: "MIT", copyright: ["Copyright (c) A"], texts: ["Shared text"] },
    ])

    expect(text.indexOf("Copyright (c) 2025 opencode")).toBeLessThan(text.indexOf("Copyright (c) 2026 jocode"))
    expect(text.indexOf("Copyright (c) 2026 jocode")).toBeLessThan(text.indexOf("Components (2)"))
    expect(text).toContain("a: MIT\n    Copyright (c) A\nb: MIT")
    expect(text.split("Shared text")).toHaveLength(2)
    expect(text).toContain("Applies to: a, b")
  })

  test("the vendored Bun notices match the pinned Bun release", async () => {
    const manifest = await Bun.file(path.join(root, "package.json")).json()

    expect((await Bun.file(path.join(root, "packages/script/notices/bun.txt")).text()).split("\n")[0]).toBe(
      String(manifest.packageManager).replace("bun@", "Bun "),
    )
  })

  // Regenerate with packages/process-daemon/script/notices.mjs after any of these change.
  test("the jocode-pty notices cover the locked crates and the pinned Ghostty and Rust", async () => {
    const daemon = path.join(root, "packages/process-daemon")
    const notices = (await Bun.file(path.join(daemon, "THIRD_PARTY_NOTICES.txt")).text()).replaceAll("\r\n", "\n")
    const lock = (await Bun.file(path.join(daemon, "Cargo.lock")).text()).replaceAll("\r\n", "\n")
    const listed = new Set(
      notices
        .split("\n")
        .flatMap((line) => line.split(", "))
        .map((entry) => entry.split(": ")[0]),
    )
    const missing = [...lock.matchAll(/^name = "([^"]+)"\nversion = "([^"]+)"$/gm)]
      .map((match) => `${match[1]} ${match[2]}`)
      .filter((crate) => !crate.startsWith("jocode-pty ") && !listed.has(crate))

    expect(missing).toEqual([])
    expect(notices).toContain((await Bun.file(path.join(daemon, "ghostty-revision")).text()).trim())
    expect(notices).toContain(
      `Rust ${(await Bun.file(path.join(daemon, "rust-toolchain.toml")).text()).match(/channel = "([^"]+)"/)![1]}`,
    )
  })
})

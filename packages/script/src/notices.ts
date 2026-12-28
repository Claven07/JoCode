import { existsSync } from "node:fs"
import { readdir } from "node:fs/promises"
import { createRequire } from "node:module"
import path from "node:path"

// Third-party notices for everything JoCode distributes. Each build lists what it bundled (Bun's metafile, Vite's
// module graph or a packaged app.asar), and this module turns that list into the license and notice texts that have
// to travel with it. A package that publishes no license text fails the build until it gets an entry below.

const root = path.resolve(import.meta.dir, "../../..")
const app = path.join(root, "packages/app")
const apache = path.join(app, "src/settings/about/notices/apache-2.0.txt")
const vendored = (file: string) => path.resolve(import.meta.dir, "../notices", file)

/** A third-party component that ships in a distribution, with the license and notice texts that go with it. */
export type Notice = {
  readonly name: string
  readonly license: string
  readonly copyright?: readonly string[]
  readonly texts: readonly string[]
}

/** A component whose texts are files in this repository or in a build cache. */
export type Component = {
  readonly name: string
  readonly license: string
  readonly files: readonly string[]
}

/** The Bun runtime that `bun build --compile` puts into an executable. */
export const bunRuntime = (version: string): Component => ({
  name: `Bun Runtime ${version}`,
  license: "MIT, statically linking LGPL-2.0 JavaScriptCore, LGPL-2.1 TinyCC and other libraries",
  files: [vendored("bun.txt")],
})

/** The persistent terminal helper built from packages/process-daemon. */
export const jocodePtyHelper: Component = {
  name: "jocode-pty (persistent terminal helper)",
  license: "MIT, statically linking Ghostty, the Rust standard library and Rust crates under their own licenses",
  files: [
    path.join(root, "packages/process-daemon/LICENSE"),
    path.join(root, "packages/process-daemon/THIRD_PARTY_NOTICES.txt"),
  ],
}

/**
 * Refuses to package a Windows build without the helper, which would leave persistent terminals unable to start. A
 * build lists the helper in its notices exactly when the executable embeds it.
 */
export function assertPtyHelper(artifact: string, notices: string) {
  if (notices.includes(jocodePtyHelper.name)) return
  throw new Error(`${artifact} does not embed jocode-pty. Build it on Windows with JOCODE_PTY_BIN set to the helper.`)
}
/** The model catalog compiled into the CLI and core packages. */
export const modelsCatalog: Component = {
  name: "models.dev catalog snapshot",
  license: "MIT",
  files: [vendored("models.dev.txt")],
}

/** The ripgrep release a CLI build embeds, from the directory it was extracted into. */
export const ripgrepNotice = (executable: string, version: string): Component => ({
  name: `ripgrep ${version}`,
  license: "MIT OR Unlicense",
  files: ["COPYING", "LICENSE-MIT", "UNLICENSE"].map((file) => path.join(path.dirname(executable), file)),
})

// Packages that publish no license file, with the text of the license their manifest declares.
const unlicensed: Readonly<Record<string, readonly string[]>> = {
  "@aws-sdk/credential-provider-http": [apache],
  "@aws-sdk/credential-provider-login": [apache],
  "@aws-sdk/nested-clients": [apache],
  // ISC, holder taken from the manifest's author; npm/agent publishes no license file.
  "@npmcli/agent": [vendored("npmcli-agent.txt")],
  // https://github.com/anomalyco/opentunnel/blob/dev/LICENSE
  "@opentunnel/client": [vendored("opentunnel.txt")],
  "@opentunnel/protocol": [vendored("opentunnel.txt")],
  "@sigstore/verify": [apache],
  "drizzle-orm": [apache],
  // The license section of the package's readme.
  "data-uri-to-buffer": [vendored("data-uri-to-buffer.txt")],
  // https://github.com/dmtrKovalenko/fff/blob/main/LICENSE
  "@ff-labs/fff-bun": [vendored("fff.txt")],
  "@ff-labs/fff-node": [vendored("fff.txt")],
  // The web UI's: MIT, holder from the manifest's author, and the license section of the package's readme.
  "@solidjs/meta": [vendored("solid-meta.txt")],
  lru_map: [vendored("lru_map.txt")],
  // https://github.com/remeda/remeda/blob/main/LICENSE
  remeda: [vendored("remeda.txt")],
  "spdx-exceptions": [vendored("spdx-exceptions.txt")],
  "spdx-license-ids": [vendored("spdx-license-ids.txt")],
  // The desktop app's dependencies.
  "@puppeteer/browsers": [apache],
  // https://github.com/getsentry/sentry-javascript/blob/develop/LICENSE
  "@sentry/server-utils": [vendored("sentry-javascript.txt")],
  // MIT, holder from the manifest's author; its repository publishes no license file.
  "lazy-val": [vendored("lazy-val.txt")],
  "legacy-javascript": [apache],
  // https://github.com/format-message/format-message/blob/master/LICENSE-MIT
  "lookup-closest-locale": [vendored("lookup-closest-locale.txt")],
  "puppeteer-core": [apache],
  // MIT, holder from the package's readme; neither it nor its repository has a license file.
  "speedline-core": [vendored("speedline-core.txt")],
}

// Native bindings publish one package per platform, none with a license file. Matched by prefix, so a target nobody
// listed (the musl builds) cannot fail the build.
const nativeBindings: ReadonlyArray<readonly [prefix: string, files: readonly string[]]> = [
  // https://github.com/dmtrKovalenko/fff/blob/main/LICENSE
  ["@ff-labs/fff-bin-", [vendored("fff.txt")]],
  // https://github.com/n0-computer/iroh-ffi
  ["@number0/iroh-", [vendored("iroh-mit.txt"), vendored("iroh-apache.txt")]],
  // https://github.com/zhangyuang/node-ffi-rs/blob/master/LICENSE
  ["@yuuang/ffi-rs-", [vendored("ffi-rs.txt")]],
]

const standardTexts = (name: string) =>
  unlicensed[name] ?? nativeBindings.find(([prefix]) => name.startsWith(prefix))?.[1]

// Third-party code a package ships compiled in, which its own license files do not cover.
const embedded: Readonly<Record<string, readonly Component[]>> = {
  // OpenTUI ships these tree-sitter grammars as WebAssembly, with highlight queries from nvim-treesitter.
  "@opentui/core": [
    { name: "tree-sitter-javascript", license: "MIT", files: [vendored("tree-sitter-javascript.txt")] },
    { name: "tree-sitter-markdown", license: "MIT", files: [vendored("tree-sitter-markdown.txt")] },
    { name: "tree-sitter-typescript", license: "MIT", files: [vendored("tree-sitter-typescript.txt")] },
    { name: "tree-sitter-zig", license: "MIT", files: [vendored("tree-sitter-zig.txt")] },
    { name: "nvim-treesitter highlight queries", license: "Apache-2.0", files: [vendored("nvim-treesitter.txt")] },
  ],
}

// Third-party source kept in the repository with its license in the header, which minification drops.
const adapted: ReadonlyArray<Component & { readonly source: string }> = [
  {
    source: "packages/ai/src/protocols/utils/partial-json.ts",
    name: "partial-json, adapted (Promplate Dev Team)",
    license: "MIT",
    files: [],
  },
  {
    source: "packages/desktop/src/renderer/window/zoom.ts",
    name: "Tauri webview zoom, adapted",
    license: "Apache-2.0 OR MIT",
    files: [apache],
  },
]

// Files the web UI ships that its module graph does not list.
const webAssets: readonly Component[] = [
  { name: "Material Icon Theme (file type icons)", license: "MIT", files: [vendored("material-icon-theme.txt")] },
  { name: "models.dev provider icons", license: "MIT", files: [vendored("models.dev.txt")] },
  { name: "Lucide (provider icon)", license: "ISC", files: [vendored("lucide.txt")] },
]

/** Fonts and icons `@jocode/ui` publishes with its sources. */
export const uiAssets: readonly Component[] = [
  ...webAssets,
  { name: "Inter (font)", license: "SIL Open Font License 1.1", files: [vendored("inter-ofl.txt")] },
]

const licenseName = /^(licen[cs]es?|copying|unlicense)([-._]|$)/i
// Notices that travel with the license: NOTICE and third-party files, and OpenTUI's PATENTS, AUTHORS and FFmpeg files.
const noticeName =
  /^(notices?|copyright|third[-_ ]?party[-_ ]?(notices?|licen[cs]es?))([-._]|$)|^(patents|authors)-|^ffmpeg-source/i

export async function componentNotice(component: Component): Promise<Notice> {
  return {
    name: component.name,
    license: component.license,
    texts: await Promise.all(component.files.map(async (file) => normalize(await Bun.file(file).text()))),
  }
}

/** Notices for the packages these bundled files came from. Workspace sources are JoCode's own, covered by LICENSE. */
export async function packageNotices(files: Iterable<string>): Promise<Notice[]> {
  // Vite's module ids carry query strings, and a NUL prefix for virtual modules.
  const modules = Array.from(files, (file) => file.replace(/^\0/, "").replace(/\?.*$/, "").replaceAll("\\", "/"))
  const directories = [...new Set(modules.flatMap((file) => packageDirectory(file) ?? []))]
  const packages = await Promise.all(
    directories.map(async (directory) => {
      // SAFETY: an installed npm package has a manifest with a name and version.
      const manifest = (await Bun.file(path.join(directory, "package.json")).json()) as Manifest
      const entries = (await readdir(directory, { withFileTypes: true })).filter(
        (entry) => licenseName.test(entry.name) || noticeName.test(entry.name),
      )
      const found = await Promise.all(
        entries.map(async (entry) => ({
          license: licenseName.test(entry.name),
          files: entry.isDirectory()
            ? (await readdir(path.join(directory, entry.name))).map((name) => path.join(directory, entry.name, name))
            : [path.join(directory, entry.name)],
        })),
      )
      return {
        manifest,
        licenses: await readAll(found.filter((item) => item.license).flatMap((item) => item.files)),
        notices: await readAll(found.filter((item) => !item.license).flatMap((item) => item.files)),
      }
    }),
  )
  const sources = await Promise.all(
    adapted
      .filter((item) => modules.some((file) => file.endsWith(`/${item.source}`)))
      .map(async (item) => {
        const notice = await componentNotice(item)
        const header = (await Bun.file(path.join(root, item.source)).text()).match(/^(\/\*[\s\S]*?\*\/|(\/\/.*\r?\n)+)/)
        if (!header) throw new Error(`${item.source} lost its license header`)
        return { ...notice, texts: [normalize(header[0]), ...notice.texts] }
      }),
  )
  return [...(await fromPackages(packages)), ...sources]
}

/** Notices for every package inside an Electron app.asar, read from the archive itself. */
export async function asarNotices(archive: string): Promise<Notice[]> {
  const file = Bun.file(archive)
  // The archive starts with two Chromium pickles: the size of the header, then the header's JSON.
  const prefix = new DataView(await file.slice(0, 16).arrayBuffer())
  const data = 8 + prefix.getUint32(4, true)
  // SAFETY: electron-builder writes the header as a tree of directories and files.
  const header = (await file.slice(16, 16 + prefix.getUint32(12, true)).json()) as AsarDirectory
  const read = (entry: AsarFile, name: string) =>
    entry.unpacked
      ? Bun.file(path.join(`${archive}.unpacked`, name)).text()
      : file.slice(data + Number(entry.offset), data + Number(entry.offset) + (entry.size ?? 0)).text()
  const directories: { readonly at: string; readonly entry: AsarDirectory }[] = []
  const walk = (entry: AsarDirectory, at: string) => {
    if (/(^|\/)node_modules\/(@[^/]+\/)?[^/@]+$/.test(at) && "package.json" in entry.files)
      directories.push({ at, entry })
    Object.entries(entry.files).forEach(([name, child]) => {
      if ("files" in child) walk(child, at ? `${at}/${name}` : name)
    })
  }
  walk(header, "")
  return fromPackages(
    await Promise.all(
      directories.map(async ({ at, entry }) => {
        const entries = Object.entries(entry.files).flatMap(([name, child]) => {
          if (!licenseName.test(name) && !noticeName.test(name)) return []
          const files: (readonly [string, AsarFile])[] =
            "files" in child
              ? Object.entries(child.files).flatMap(([nested, item]) =>
                  "files" in item ? [] : [[`${at}/${name}/${nested}`, item] as const],
                )
              : [[`${at}/${name}`, child]]
          return files.map(([target, item]) => ({ license: licenseName.test(name), target, item }))
        })
        const text = async (wanted: boolean) =>
          Promise.all(
            entries
              .filter((item) => item.license === wanted)
              .map(async (item) => normalize(await read(item.item, item.target))),
          )
        const manifestEntry = entry.files["package.json"]
        if (!manifestEntry || "files" in manifestEntry) throw new Error(`${archive}: ${at} has no package.json file`)
        // SAFETY: an installed npm package has a manifest with a name and version.
        const manifest = JSON.parse(await read(manifestEntry, `${at}/package.json`)) as Manifest
        return { manifest, licenses: await text(true), notices: await text(false) }
      }),
    ),
  )
}

/** Third-party content of a web UI build: the packages in its module list and what the app ships besides code. */
export async function webUiNotices(moduleList: string, options = { serviceWorker: true }): Promise<Notice[]> {
  const modules = (await Bun.file(moduleList).text()).split("\n").filter(Boolean)
  if (modules.length === 0) throw new Error(`The web UI build listed no modules in ${moduleList}`)
  const require = createRequire(path.join(app, "package.json"))
  // Vite injects preload helpers, and Workbox inlines its runtime into sw.js, outside the module graph.
  const runtime = [require.resolve("vite/package.json")]
  if (options.serviceWorker) {
    const workbox = createRequire(
      createRequire(require.resolve("vite-plugin-pwa")).resolve("workbox-build/package.json"),
    )
    runtime.push(
      ...["workbox-core", "workbox-precaching", "workbox-routing", "workbox-strategies"].map((name) =>
        workbox.resolve(`${name}/package.json`),
      ),
    )
  }
  return [
    ...(await packageNotices([...modules, ...runtime, ...(await stylesheetImports())])),
    ...(await appNotices()),
    ...(await Promise.all(webAssets.map(componentNotice))),
  ]
}

// Packages that stylesheets pull in with CSS `@import`, which the module graph does not list.
async function stylesheetImports() {
  const packages = path.join(root, "packages")
  const found = new Set<string>()
  for await (const file of new Bun.Glob("{app,ui,session-ui,gui-plugins}/src/**/*.css").scan({ cwd: packages })) {
    const stylesheet = path.join(packages, file)
    for (const match of (await Bun.file(stylesheet).text()).matchAll(/@import\s+["']((?:@[\w.-]+\/)?\w[\w.-]*)/g)) {
      if (match[1].startsWith("@jocode/")) continue
      found.add(installedPackage(path.dirname(stylesheet), match[1]))
    }
  }
  return [...found]
}

function installedPackage(from: string, name: string): string {
  const manifest = path.join(from, "node_modules", name, "package.json")
  if (existsSync(manifest)) return manifest
  if (path.dirname(from) === from) throw new Error(`Cannot find the package ${name} that a stylesheet imports`)
  return installedPackage(path.dirname(from), name)
}

/** The text of a THIRD_PARTY_NOTICES file: JoCode's license, the components, then each distinct text once. */
export async function renderNotices(artifact: string, notices: readonly Notice[]) {
  const license = normalize(await Bun.file(path.join(root, "LICENSE")).text())
  const components = [...new Map(notices.map((notice) => [notice.name, notice])).values()].toSorted((a, b) =>
    a.name < b.name ? -1 : 1,
  )
  const texts = new Map<string, string[]>()
  components.forEach((component) =>
    new Set(component.texts).forEach((text) => texts.set(text, [...(texts.get(text) ?? []), component.name])),
  )
  return [
    `JoCode - Third-Party Notices (${artifact})`,
    "=".repeat(80),
    "",
    "JoCode builds on upstream OpenCode. This distribution also contains the third-party components listed below,",
    "under their own licenses.",
    "",
    "--- JoCode / OpenCode (MIT) ---",
    license,
    "",
    "=".repeat(80),
    `Components (${components.length})`,
    "=".repeat(80),
    "",
    ...components.flatMap((component) => [
      `${component.name}: ${component.license}`,
      ...(component.copyright ?? []).map((line) => `    ${line}`),
    ]),
    "",
    "=".repeat(80),
    "License and notice texts",
    "=".repeat(80),
    ...[...texts].flatMap(([text, names]) => [
      "",
      "-".repeat(80),
      ...wrap(`Applies to: ${names.join(", ")}`, 100),
      "-".repeat(80),
      text,
    ]),
    "",
  ].join("\n")
}

type Manifest = {
  readonly name: string
  readonly version?: string
  readonly license?: string | { readonly type?: string }
  readonly licenses?: ReadonlyArray<{ readonly type?: string }>
  readonly author?: string | { readonly name?: string }
}

type AsarFile = { readonly offset?: string; readonly size?: number; readonly unpacked?: boolean }

type AsarDirectory = { readonly files: Readonly<Record<string, AsarDirectory | AsarFile>> }

async function fromPackages(
  packages: ReadonlyArray<{
    readonly manifest: Manifest
    readonly licenses: readonly string[]
    readonly notices: readonly string[]
  }>,
) {
  // Workspace packages are JoCode's own code.
  const thirdParty = packages.filter((item) => !item.manifest.name.startsWith("@jocode/"))
  const missing = thirdParty.filter((item) => item.licenses.length === 0 && !standardTexts(item.manifest.name))
  if (missing.length)
    throw new Error(
      `No license text for ${missing.map((item) => `${item.manifest.name}@${item.manifest.version}`).join(", ")}. Add one to the unlicensed table in packages/script/src/notices.ts.`,
    )
  const notices = await Promise.all(
    thirdParty.map(async (item): Promise<Notice> => {
      const declared = item.licenses.length ? undefined : await readAll(standardTexts(item.manifest.name)!)
      const author = typeof item.manifest.author === "string" ? item.manifest.author : item.manifest.author?.name
      return {
        name: `${item.manifest.name} ${item.manifest.version ?? ""}`.trim(),
        license:
          (typeof item.manifest.license === "string" ? item.manifest.license : item.manifest.license?.type) ??
          item.manifest.licenses?.map((entry) => entry.type).join(" OR ") ??
          "see license text",
        // A standard license text names no holder, so the manifest's author stands in.
        copyright: declared && author ? [`Author: ${author}`] : undefined,
        texts: [...(declared ?? item.licenses), ...item.notices],
      }
    }),
  )
  const parts = await Promise.all(thirdParty.flatMap((item) => embedded[item.manifest.name] ?? []).map(componentNotice))
  return [...notices, ...parts]
}

// The web UI shows these itself (Settings, About, Third-party notices), so the distributions repeat the same data.
async function appNotices(): Promise<Notice[]> {
  // Imported by path so the app's Vite `?raw` imports stay out of the type-check of the build scripts.
  const directory = path.join(app, "src/settings/about/notices")
  const data: {
    readonly notices: ReadonlyArray<{ name: string; license: string; notice: string; text: string }>
    readonly crateNotices: {
      readonly crates: ReadonlyArray<{
        name: string
        version: string
        license: string
        copyright: readonly string[]
        texts: readonly string[]
      }>
      readonly texts: ReadonlyArray<{ id: string; text: string }>
    }
  } = await import(path.join(directory, "notices.ts"))
  const fonts: {
    readonly fonts: { license: string; families: ReadonlyArray<{ name: string; copyright: readonly string[] }> }
  } = await import(path.join(directory, "fonts.ts"))
  const texts = new Map(data.crateNotices.texts.map((item) => [item.id, normalize(item.text)]))
  return [
    ...data.notices.map((item) => ({
      name: item.name,
      license: item.license,
      texts: [normalize(item.notice), normalize(item.text)],
    })),
    ...fonts.fonts.families.map((family) => ({
      name: `${family.name} (Office preview fonts)`,
      license: "SIL Open Font License 1.1",
      copyright: family.copyright,
      texts: [normalize(fonts.fonts.license)],
    })),
    ...data.crateNotices.crates.map((crate) => ({
      name: `${crate.name} ${crate.version} (BetterOffice engine crate)`,
      license: crate.license,
      copyright: crate.copyright,
      texts: crate.texts.map((id) => {
        const text = texts.get(id)
        if (!text) throw new Error(`Unknown crate license text ${id}`)
        return text
      }),
    })),
  ]
}

function packageDirectory(file: string) {
  const at = file.lastIndexOf("/node_modules/")
  if (at < 0) return undefined
  const [first, second] = file.slice(at + "/node_modules/".length).split("/")
  const name = first.startsWith("@") ? `${first}/${second}` : first
  // Hidden folders such as node_modules/.vite hold build caches rather than packages.
  if (name.startsWith(".")) return undefined
  return `${file.slice(0, at)}/node_modules/${name}`
}

function readAll(files: readonly string[]) {
  return Promise.all(files.toSorted().map(async (file) => normalize(await Bun.file(file).text())))
}

function normalize(text: string) {
  return text
    .replace(/^\uFEFF/, "")
    .replaceAll("\r\n", "\n")
    .replace(/[ \t]+$/gm, "")
    .trim()
}

function wrap(line: string, width: number) {
  return line.split(" ").reduce<string[]>((lines, word) => {
    const last = lines.at(-1)
    if (last === undefined || last.length + word.length + 1 > width) return [...lines, word]
    return [...lines.slice(0, -1), `${last} ${word}`]
  }, [])
}

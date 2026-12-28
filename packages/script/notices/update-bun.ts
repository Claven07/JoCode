#!/usr/bin/env bun
// Regenerates bun.txt: the license notices of the Bun runtime that `bun build --compile` puts into JoCode's
// executables. Run it whenever `packageManager` moves to another Bun release; test/notices.test.ts checks that.
import path from "node:path"

const manifest = await Bun.file(path.resolve(import.meta.dir, "../../../package.json")).json()
// SAFETY: the root manifest pins the package manager as `bun@<version>`.
const version = (manifest.packageManager as string).slice("bun@".length)
const github = (repository: string, file: string) => `https://raw.githubusercontent.com/${repository}/${file}`

// Bun's LICENSE.md names each library's license but mostly only links to it, and redistributing a compiled
// executable carries those notices along, so their texts are reproduced here.
const libraries: ReadonlyArray<readonly [name: string, ...urls: string[]]> = [
  ["boringssl", github("google/boringssl", "main/LICENSE"), github("google/boringssl", "master/LICENSE")],
  ["brotli", github("google/brotli", "master/LICENSE")],
  ["libarchive", github("libarchive/libarchive", "master/COPYING")],
  ["lol-html", github("cloudflare/lol-html", "main/LICENSE"), github("cloudflare/lol-html", "master/LICENSE")],
  ["ls-hpack", github("litespeedtech/ls-hpack", "master/LICENSE")],
  ["ls-qpack", github("litespeedtech/ls-qpack", "master/LICENSE")],
  ["lsquic", github("litespeedtech/lsquic", "master/LICENSE")],
  ["lsquic (Chromium proto-quic portions)", github("litespeedtech/lsquic", "master/LICENSE.chrome")],
  ["mimalloc", github("microsoft/mimalloc", "main/LICENSE"), github("microsoft/mimalloc", "master/LICENSE")],
  ["picohttpparser", github("h2o/picohttpparser", "master/picohttpparser.c")],
  ["zstd", github("facebook/zstd", "dev/LICENSE")],
  ["simdutf", github("simdutf/simdutf", "master/LICENSE-APACHE")],
  ["uSockets", github("uNetworking/uSockets", "master/LICENSE")],
  ["zlib-ng", github("zlib-ng/zlib-ng", "develop/LICENSE.md")],
  ["c-ares", github("c-ares/c-ares", "main/LICENSE.md")],
  ["ICU", github("unicode-org/icu", "main/LICENSE")],
  ["libbase64", github("aklomp/base64", "master/LICENSE")],
  ["libuv", github("libuv/libuv", "v1.x/LICENSE")],
  ["libdeflate", github("ebiggers/libdeflate", "master/COPYING")],
  ["libjpeg-turbo", github("libjpeg-turbo/libjpeg-turbo", "main/LICENSE.md")],
  ["libspng", github("randy408/libspng", "master/LICENSE")],
  ["libwebp", github("webmproject/libwebp", "main/COPYING")],
  // highway is Apache-2.0 or BSD-3-Clause.
  ["highway", github("google/highway", "master/LICENSE")],
  ["uucode", github("jacobsandlund/uucode", "main/LICENSE.md")],
  ["uWebSockets", github("uNetworking/uWebSockets", "master/LICENSE")],
  ["TigerBeetle IO", github("tigerbeetle/tigerbeetle", "main/LICENSE")],
  ["LLVM libc++abi", github("llvm/llvm-project", "main/libcxxabi/LICENSE.TXT")],
  ["esbuild (port)", github("evanw/esbuild", "main/LICENSE.md")],
  ["typescript-go (port)", github("microsoft/typescript-go", "main/LICENSE")],
  ["ESLint (port)", github("eslint/eslint", "main/LICENSE")],
  ["oxc (port)", github("oxc-project/oxc", "main/LICENSE")],
  ["Prettier (port)", github("prettier/prettier", "main/LICENSE")],
  ["Biome (port)", github("biomejs/biome", "main/LICENSE-MIT")],
  // JavaScriptCore and WebKit are LGPL-2.0, TinyCC is LGPL-2.1.
  ["JavaScriptCore and WebKit (GNU LGPL 2.0)", "https://www.gnu.org/licenses/old-licenses/lgpl-2.0.txt"],
  ["TinyCC (GNU LGPL 2.1)", "https://www.gnu.org/licenses/old-licenses/lgpl-2.1.txt"],
]

const inventory = await download(github("oven-sh/bun", `bun-v${version}/LICENSE.md`))
const texts = await Promise.all(
  libraries.map(async ([name, ...urls]) => {
    const text = await download(...urls)
    // picohttpparser carries its MIT license in its source header only.
    return `${"-".repeat(80)}\n${name}\n${urls[0]}\n${"-".repeat(80)}\n${
      name === "picohttpparser" ? (text.match(/^\/\*[\s\S]*?\*\//)?.[0] ?? text) : text
    }`
  }),
)

await Bun.write(
  path.join(import.meta.dir, "bun.txt"),
  [
    `Bun ${version}`,
    "",
    "Bun's own license inventory (LICENSE.md) follows, then the license texts of the libraries it links statically.",
    "Libraries only listed in the inventory (polyfills and smaller ports) are identified there by name, license and",
    "source.",
    "",
    inventory,
    "",
    ...texts,
    "",
  ].join("\n"),
)
console.log(`Wrote bun.txt for Bun ${version} with ${libraries.length} license texts`)

async function download(...urls: readonly string[]) {
  const failures: string[] = []
  for (const url of urls) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const response = await fetch(url, { signal: AbortSignal.timeout(30_000) }).catch((error: Error) => error)
      if (response instanceof Response && response.ok) return (await response.text()).replaceAll("\r\n", "\n").trim()
      if (response instanceof Response && response.status === 404) break
      await Bun.sleep(1000 * (attempt + 1))
    }
    failures.push(url)
  }
  throw new Error(`Could not download ${failures.join(", ")}`)
}

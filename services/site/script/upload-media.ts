// Uploads the heavy media in public/ (src/lib/media.ts `inBucket`) to a JoCode-owned files bucket,
// which the /files route serves (services/files), under site/2026-11 at the same path, and writes
// media-manifest.txt. Not part of the build.
//
//   bun ./script/upload-media.ts --manifest            rewrite media-manifest.txt from public/
//   JOCODE_FILES_BUCKET=<bucket> bun ./script/upload-media.ts   print the uploads (dry run)
//   JOCODE_FILES_BUCKET=<bucket> bun ./script/upload-media.ts --run
// The bucket must be provisioned for JoCode. The prefix must match mediaBase in src/lib/media.ts.
import { createHash } from "node:crypto"
import path from "node:path"
import { Glob } from "bun"
import { inBucket, mediaBase } from "../src/lib/media"

const root = path.resolve(import.meta.dir, "..")
const publicDir = path.join(root, "public")
const bucket = process.env.JOCODE_FILES_BUCKET
const prefix = mediaBase.replace(/^\/files\//, "")
const run = process.argv.includes("--run")
const writeManifest = process.argv.includes("--manifest")

if (bucket && /^opencode(?:[-_]|$)/i.test(bucket)) throw new Error("JOCODE_FILES_BUCKET cannot use an upstream OpenCode bucket")
if (run && !bucket) throw new Error("Set JOCODE_FILES_BUCKET to a JoCode-owned R2 bucket before uploading")

const files = (await Array.fromAsync(new Glob("**/*").scan({ cwd: publicDir }))).filter(inBucket).sort()

const types: Record<string, string> = {
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
  zip: "application/zip",
  glb: "model/gltf-binary",
  gltf: "model/gltf+json",
}

if (writeManifest) {
  const lines = await Promise.all(
    files.map(async (file) => {
      const bytes = await Bun.file(path.join(publicDir, file)).arrayBuffer()
      return `${createHash("sha256").update(new Uint8Array(bytes)).digest("hex")}  ${bytes.byteLength}  /${file}`
    }),
  )
  await Bun.write(
    path.join(root, "media-manifest.txt"),
    `# sha256  bytes  path: the files script/upload-media.ts uploads to <files bucket>/${prefix}\n${lines.join("\n")}\n`,
  )
  console.log(`media-manifest.txt: ${files.length} files`)
  process.exit(0)
}

for (const file of files) {
  const key = `${prefix}/${file}`
  const type = types[path.extname(file).slice(1).toLowerCase()] ?? "application/octet-stream"
  if (!run) {
    console.log(`would upload ${bucket ?? "[set JOCODE_FILES_BUCKET]"}/${key} (${type})`)
    continue
  }
  await Bun.$`cf r2 objects put ${key} --bucket-name ${bucket!} --file ${path.join(publicDir, file)} --content-type ${type}`.cwd(
    root,
  )
}
console.log(`${run ? "uploaded" : "dry run:"} ${files.length} files${bucket ? ` to ${bucket}/${prefix}` : ""}`)

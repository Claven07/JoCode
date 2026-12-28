#!/usr/bin/env bun
// Renders the social preview image and the icons from the JoCode mark and the captured session:
//   public/og.png (1200x630), public/apple-touch-icon.png (180x180), public/favicon.ico (32x32)
import { chromium } from "@playwright/test"
import path from "node:path"
import capture from "../src/content/session.json"

const website = path.resolve(import.meta.dir, "..")
const publicDir = path.join(website, "public")
const dataURL = async (file: string, type: string) =>
  `data:${type};base64,${Buffer.from(await Bun.file(path.join(publicDir, file)).arrayBuffer()).toString("base64")}`
const mark = await dataURL("favicon.svg", "image/svg+xml")
const sans = await dataURL("fonts/instrument-sans-latin.woff2", "font/woff2")
const mono = await dataURL("fonts/openmono-regular-latin.woff2", "font/woff2")

// The lines of the captured diff, drawn with the colors the terminal used.
const frame = capture.steps.find((step) => step.id === "edit")!.wide
const changed = frame.lines.findIndex((line) => line.some((cells) => cells.t.includes("recent.length >= options")))
const diff = frame.lines
  .slice(changed - 3, changed + 3)
  .map((line) =>
    line
      .map(
        (cells) =>
          `<span style="left:${cells.x}ch;width:${cells.w}ch;color:${capture.palette[cells.f]};background:${capture.palette[cells.b]}">${escape(cells.t)}</span>`,
      )
      .join(""),
  )
  .map((line) => `<div class="line">${line}</div>`)
  .join("")

const social = `<!doctype html><style>
@font-face { font-family: Sans; src: url(${sans}); font-weight: 400 700; font-stretch: 75% 100%; }
@font-face { font-family: Mono; src: url(${mono}); }
body { margin: 0; width: 1200px; height: 630px; overflow: hidden; background: #09090b; color: #f4f4f6; font-family: Sans; }
header { display: flex; align-items: center; gap: 18px; padding: 64px 72px 0; font-size: 34px; font-weight: 700; }
header img { width: 52px; height: 52px; }
h1 { margin: 36px 72px 0; font-size: 84px; line-height: 0.98; font-weight: 650; font-stretch: 80%; letter-spacing: -0.018em; }
p { margin: 24px 72px 0; font-size: 28px; color: #a0a4b0; }
.diff { position: absolute; right: 0; bottom: 0; width: 640px; height: 156px; overflow: hidden; border-top: 1px solid rgba(255,255,255,0.17); border-left: 1px solid rgba(255,255,255,0.17); border-top-left-radius: 12px; background: #09090b; padding-top: 6px; font-family: Mono; font-size: 16px; line-height: 25px; white-space: pre; }
.line { position: relative; height: 25px; margin-left: -20px; }
.line span { position: absolute; top: 0; height: 25px; overflow: hidden; }
</style>
<header><img src="${mark}" alt="">JoCode</header>
<h1>Your code. Your workflow.<br>Your intelligence.</h1>
<p>An open-source AI coding agent</p>
<div class="diff">${diff}</div>`

const browser = await chromium.launch()
const render = async (html: string, width: number, height: number) => {
  const page = await browser.newPage({ viewport: { width, height } })
  await page.setContent(html)
  await page.evaluate(() => document.fonts.ready)
  const png = await page.screenshot()
  await page.close()
  return png
}
const icon = (size: number) =>
  `<!doctype html><body style="margin:0;background:#111317"><img src="${mark}" width="${size}" height="${size}" style="display:block">`

await Bun.write(path.join(publicDir, "og.png"), await render(social, 1200, 630))
await Bun.write(path.join(publicDir, "apple-touch-icon.png"), await render(icon(180), 180, 180))
await Bun.write(path.join(publicDir, "favicon.ico"), ico(await render(icon(32), 32, 32), 32))
await browser.close()
console.log("Wrote public/og.png, public/apple-touch-icon.png and public/favicon.ico")

// An ICO file holding one PNG image.
function ico(png: Buffer, size: number) {
  const header = Buffer.alloc(22)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(1, 4)
  header.writeUInt8(size, 6)
  header.writeUInt8(size, 7)
  header.writeUInt16LE(1, 10)
  header.writeUInt16LE(32, 12)
  header.writeUInt32LE(png.length, 14)
  header.writeUInt32LE(header.length, 18)
  return Buffer.concat([header, png])
}

function escape(text: string) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
}

import tailwindcss from "@tailwindcss/vite"
import { defineConfig } from "vite"
import solid from "vite-plugin-solid"

export default defineConfig({
  // SITE_BASE=/JoCode/ builds for a sub-path, such as a GitHub Pages project site.
  base: process.env.SITE_BASE ?? "/",
  plugins: [tailwindcss(), solid({ ssr: true })],
  build: { target: "es2022" },
  ssr: { noExternal: true },
  server: { port: 4321 },
})

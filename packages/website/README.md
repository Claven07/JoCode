# JoCode website

The product website for JoCode: a static site built with SolidJS, Vite and Tailwind CSS. It does not import any other
JoCode package, and no other package imports it.

## Run it

From the repository root, after `bun install`:

```bash
bun run --cwd packages/website dev       # development server on http://localhost:4321
bun run --cwd packages/website build     # static site in packages/website/dist
bun run --cwd packages/website preview   # serve the build on http://127.0.0.1:4322
```

Type-check it with `bun typecheck` from `packages/website`.

## Deploy

`dist` holds one HTML file per page and needs no server code. Two environment variables depend on the host:

- `SITE_URL=https://example.com` adds canonical and Open Graph URLs, including the preview image. JoCode has no domain
  yet, so the default build leaves them out.
- `SITE_BASE=/JoCode/` builds for a sub-path, such as a GitHub Pages project site.

## Product visuals

The terminal frames on the home page and the web app screenshots come from the real product:

```bash
bun run --cwd packages/website capture   # src/content/session.json and src/assets/web-session-*.webp
bun run --cwd packages/website brand     # public/og.png and the icons
```

`capture` runs JoCode from source in a temporary profile with a sample project. A local stand-in model replies with a
fixed script, and every tool call it makes runs for real. It needs free ports 4597, 4611 and 40900 and Playwright's
Chromium (`bunx playwright install chromium`). It refuses to write a capture that shows this machine's host or user
name. Re-run it when the terminal interface or web app changes, and check the images before committing them.

## Content rules

Every claim on the site should be true of the current code. Instructions come from the root `README.md`; the Windows
helper steps follow `docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md`. Do not add download buttons, package names,
release versions or usage numbers until they exist.

The footer and About page carry the required attribution for the code JoCode is built from. Keep it.

## Fonts

`public/fonts` holds Instrument Sans and OpenMono subsets with their SIL Open Font License texts. The OpenMono files
are the web app's Latin subsets without the upstream logo glyph (U+10C0DE), so do not replace them with the app's files.

# JoCode Desktop

The JoCode Desktop app, built with Electron.

## Development

```bash
bun install
bun dev
```

## Build

`bun run build` prepares `resources/` (icons, metainfo and the bundled CLI) and builds the app into `out/`.
`bun run pack` then packages it, unsigned, into `dist/desktop/` at the repository root: a `.app` tarball on macOS,
the unpacked app on Windows, and AppImage/deb/rpm on Linux. The release workflow signs and notarizes afterwards.

```bash
bun run build && bun run pack
```

Both read the same environment as every other release package:

| Variable           | Meaning                                                                                                         |
| ------------------ | --------------------------------------------------------------------------------------------------------------- |
| `JOCODE_CHANNEL`   | `dev` (default), `beta`, or `latest`/`prod`. Picks the app identity, icons and bundled CLI.                     |
| `JOCODE_VERSION`   | Version stamped into the app and its packages.                                                                  |
| `JOCODE_TARGET`    | `darwin-arm64`, `darwin-x64`, `windows-arm64`, `windows-x64`, `linux-x64`, `linux-arm64`. Defaults to the host. |

The packaging scripts also accept legacy-named aliases of `JOCODE_CHANNEL` and `JOCODE_TARGET`. `JOCODE_VERSION` has no alias, and the Vite build (`electron.vite.config.ts`) reads only `JOCODE_CHANNEL`.

The CLI is placed outside `app.asar` in the application's resources directory, and packaging fails if it is missing.
Build the matching JoCode CLI into `packages/cli/dist` before packaging Desktop. JoCode platform packages and update feeds
are not published; the download path fails closed instead of fetching artifacts from upstream sources.

`bun dev` is separate from packaging: it uses local renderer/server mode, the dev app identity, and the CLI source by
default. `bun dev --download-server <version>` requires JoCode release artifacts and currently fails until those artifacts
are published.

## Release status

JoCode's desktop signing, distribution, and update infrastructure is not configured in this repository. Desktop package
metadata disables publishing until JoCode-owned release feeds and signing identities are available. The existing desktop
application IDs remain in place for compatibility with installed settings and notification registration. JoCode uses the
`jocode://` deep-link scheme and still registers and accepts a legacy-named scheme so existing links keep working
(`src/main/lifecycle/environment.ts`).

## Startup benchmark

`perf/startup.bench.ts` times a launch with strobe (`@hona/strobe` in the root catalog), from process spawn to what a
person waits for, in pairs of launches of two builds with an interval per case. Every launch runs in a private home
(its own `%APPDATA%`, XDG folders, database, config and service registration; the developer's `OPENCODE_*`, `OTEL_*`
and `SENTRY_*` environment removed), so it does not touch the developer's app, profile or live service. The profile does
not remove `JOCODE_*` variables, and they take priority over the profile's legacy-named settings, so unset them in the
shell you launch from.

| Case                            | Launch                                                                              | Ends on      |
| ------------------------------- | ----------------------------------------------------------------------------------- | ------------ |
| launch to Home                  | Profile kept from earlier launches; the service already runs, from the bundled CLI. | Home         |
| launch to a restored tab        | Profile kept; the first launch's onboarding draft is restored.                      | The composer |
| launch to Home, service stopped | Profile kept; the desktop spawns its service.                                       | Home         |
| first launch                    | No profile or GPU shader caches: right after an install, onboarding opens a draft.  | The composer |
| dev start to Home               | `bun dev:desktop` with Vite's caches and `out` deleted.                             | Home         |

```bash
# A returning user's launches of two packaged builds (pack each with JOCODE_CHANNEL=beta or prod), or two installed
# channels. `opencode` and `opencode-beta` are the `apps` profiles in the root strobe.json. They locate the installed
# app by the legacy-named paths written there, so measure a build installed under another name with `exe:<path>`.
strobe bench perf/startup.bench.ts --target desktop --base exe:<old>/JoCode.exe --head exe:<new>/JoCode.exe
strobe bench perf/startup.bench.ts --target desktop --base app:opencode --head app:opencode-beta

# The first launch after an install.
strobe bench perf/startup.bench.ts --target install --base app:opencode --head app:opencode-beta

# The dev loop's cold start, dev against this checkout.
strobe bench perf/startup.bench.ts --target dev --base origin/dev --head .
```

strobe runs on Windows, macOS and Linux. Windows measures the most; on macOS a packaged launch needs a build whose bundle
id this account has never run (`packages/app/perf/README.md` lists what each OS gives).

Besides `launch.ready`, each launch reports its milestones as `launch.<name>` in ms since spawn: the main process's own
marks from its log (`entry`, `electron`, `window`, `served`, `bundle`, `logging`, `storage`, `init`, `layers`,
`visible`, `service.starting`, `service.ready`; `src/main/lifecycle/marks.ts`), or each step of the dev command's
output. `launch.painted` and `launch.settled` are when the window's pixels first and last changed, `cpu.work` is the CPU
every process used until ready, and `launch.node.*` is Node's bootstrap timing in builds that accept `--inspect`. The
first launch of each build is discarded, because a new binary pays the antivirus scan. The packaged
returning-user cases keep the GPU shader caches their build compiled in earlier launches, as a person's machine has
them; `first launch` starts each launch without them. `--why always` adds a profiled
launch per build: the main process and the renderer, both from their first statement.

A packaged beta or prod build registers itself as the deep-link protocol handler when it starts, even from the bench;
the installed app takes the registration back on its next launch. Those channels run with `HTTPS_PROXY` pointed at a
closed port (`--offline` forces it for dev) so the updater's first check fails fast instead of reaching GitHub.

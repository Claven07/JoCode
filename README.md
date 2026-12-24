<p align="center">
  <a href="https://github.com/Claven07/JoCode">
    <picture>
      <source srcset=".github/assets/jocode-logo-dark.svg" media="(prefers-color-scheme: dark)">
      <source srcset=".github/assets/jocode-logo-light.svg" media="(prefers-color-scheme: light)">
      <img src=".github/assets/jocode-logo-light.svg" alt="JoCode logo">
    </picture>
  </a>
</p>
<p align="center">An independent open-source AI coding agent workspace.</p>

<p align="center">
  <a href="README.md">English</a> |
  <a href="README.zh.md">简体中文</a> |
  <a href="README.zht.md">繁體中文</a> |
  <a href="README.ko.md">한국어</a> |
  <a href="README.de.md">Deutsch</a> |
  <a href="README.es.md">Español</a> |
  <a href="README.fr.md">Français</a> |
  <a href="README.it.md">Italiano</a> |
  <a href="README.da.md">Dansk</a> |
  <a href="README.ja.md">日本語</a> |
  <a href="README.pl.md">Polski</a> |
  <a href="README.ru.md">Русский</a> |
  <a href="README.bs.md">Bosanski</a> |
  <a href="README.ar.md">العربية</a> |
  <a href="README.no.md">Norsk</a> |
  <a href="README.br.md">Português (Brasil)</a> |
  <a href="README.th.md">ไทย</a> |
  <a href="README.tr.md">Türkçe</a> |
  <a href="README.uk.md">Українська</a> |
  <a href="README.bn.md">বাংলা</a> |
  <a href="README.gr.md">Ελληνικά</a> |
  <a href="README.vi.md">Tiếng Việt</a>
</p>

---

## Overview

**JoCode** is an independent, open-source workspace for AI coding agents. It runs interactive agent sessions against your projects, with diff inspection, file navigation, terminal sessions and support for many model providers.

A local JoCode server runs the agents and stores your sessions. The terminal interface (TUI), the web app and the Electron desktop app are clients of that server.

## Features

- **Agent sessions**: agents read your code, edit files and run commands inside a project, and every step is recorded in the session history.
- **Review tools**: inspect diffs, browse project files and open terminal sessions next to the conversation.
- **Model providers**: use providers from the [models.dev](https://models.dev) catalog, such as Anthropic and OpenAI, or configure your own compatible endpoint. The catalog is bundled, and the server also refreshes it online by default (see [Model Providers](#model-providers)).
- **Permissions**: every tool action is checked against ordered permission rules, and the last matching rule allows it, asks you or denies it. The default rules allow everything except reading `.env` files, which asks first (see [Permissions, Isolation & Security](#permissions-isolation--security)).
- **Extensibility**: configure custom agents, commands, skills, MCP servers, LSP servers, formatters and plugins.

## Components

| Component                  | Package            | Description                                                           |
| -------------------------- | ------------------ | --------------------------------------------------------------------- |
| CLI and background service | `packages/cli`     | The `jocode` command. It starts the TUI and manages the local server. |
| Terminal interface (TUI)   | `packages/tui`     | Full-screen terminal client.                                          |
| Web app                    | `packages/app`     | Browser client served by the local server.                            |
| Desktop app                | `packages/desktop` | Electron application built on the web app.                            |
| Server                     | `packages/server`  | HTTP API that the clients use.                                        |
| Core                       | `packages/core`    | Sessions, agents, tools, permissions, providers and persistence.      |
| SDK                        | `packages/sdk`     | In-process host for Promise and Effect apps. It opens no listener.    |
| Client                     | `packages/client`  | TypeScript client for the server API (Promise and Effect).            |
| Plugin API                 | `packages/plugin`  | Interfaces for JoCode plugins.                                        |
| Native CLI (preview)       | `packages/cli-rs`  | Experimental Rust client. It is not shipped yet.                      |

## Technology Stack

- **Runtime and language**: [Bun](https://bun.sh) and TypeScript, with [Effect](https://effect.website) for services, concurrency and schemas.
- **Interfaces**: SolidJS for the web and desktop UI (built with Vite and Tailwind CSS), OpenTUI for the terminal interface and Electron for the desktop app.
- **Storage**: SQLite through Drizzle ORM.
- **Tooling**: Turborepo for workspace tasks, oxlint and ast-grep for linting. The native CLI preview is written in Rust.

## Agents & Architecture

JoCode is a Bun workspace monorepo. Runtime dependencies flow in one direction: `packages/schema` defines shared contracts, `packages/core` and `packages/protocol` build on it, and `packages/server` composes them into the HTTP API. The `packages/client` package depends only on the schema and protocol packages, never on core or server, and `packages/sdk` combines the client, core and server packages.

JoCode has two built-in agents you can switch between during a session, with `Shift+Tab` in the terminal interface or `Mod+.` in the web app:

- **build** — Default full-access development agent for reading, editing, and running commands
- **plan** — Analysis and planning agent for reviewing codebases and planning changes. It denies file edits, but shell commands follow your permission rules like any other agent

JoCode also includes a **general** subagent for multi-step search and parallel tasks. You don't switch to it; you invoke it by mentioning `@general` in a message.

## Development

No prebuilt JoCode releases are published yet, so run JoCode from source. It needs the Bun version named in the `packageManager` field of [package.json](./package.json), or newer. Install dependencies from the repository root:

```bash
bun install
```

### Terminal Interface

Start the terminal interface. Pass a directory to open another project, or `.` to open this repository:

```bash
bun dev [directory]
```

### Web Application

The web app connects to a local JoCode server on port 4096. Start the server and the app in separate terminals:

```bash
bun dev serve --port 4096
bun --cwd packages/app dev
```

Build the web application:

```bash
bun --cwd packages/app build
```

### Desktop Application

Run the Electron desktop app from source:

```bash
bun run dev:desktop
```

See [packages/desktop/README.md](./packages/desktop/README.md) for packaging. Signed desktop installers are not published.

## Windows

### Build the Standalone CLI

Build the standalone Windows x64 CLI executable and portable ZIP archive (see [docs/release/WINDOWS_INSTALLATION_GUIDE.md](./docs/release/WINDOWS_INSTALLATION_GUIDE.md) and [docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md](./docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md) for installation, prerequisites, and verification):

```powershell
$env:NODE_OPTIONS = "--max-old-space-size=4096"
bun --cwd packages/cli run build:windows
bun --cwd packages/cli run package:windows
```

### Install and Run

After the Windows build completes, install the CLI for your user from the repository's locally generated build directory, `packages\cli\dist\windows-x64`. The script installs to `%LOCALAPPDATA%\Programs\JoCode` without admin rights, and the installed CLI runs without Bun:

```powershell
powershell -ExecutionPolicy Bypass -File .\packages\cli\script\install.ps1 -SourceDir .\packages\cli\dist\windows-x64 -AddToPath
```

Open a new terminal so the updated user `PATH` takes effect, then run JoCode from a project directory:

```powershell
jocode --version
jocode
```

The interactive interface needs a Windows console (Windows Terminal, PowerShell or CMD). The executable is unsigned, so Microsoft Defender SmartScreen may warn about it. Updating, uninstalling and data locations are covered in the installation guide.

## Build & Verification

Run lint and type checks for the whole workspace from the repository root:

```bash
bun run check
```

Tests cannot run from the repository root. Run them, and typechecks while you iterate, from the affected package directory. For example:

```bash
cd packages/core
bun run test
bun typecheck
```

When you change GUI packages or GUI plugin code (`packages/app`, `packages/desktop`, `packages/gui-plugins`, `packages/plugin/src/gui`, `packages/ui`, `packages/session-ui`), also run `bun run lint:changed origin/main`. `bun run check` does not run it, and it needs a base ref because this repository has no `dev` branch. See [CONTRIBUTING.md](./CONTRIBUTING.md) and the nearest `AGENTS.md` file for package-specific instructions.

## Model Providers

JoCode sends your prompts and code context to the model provider you use, such as Anthropic or OpenAI. Each provider is a separate service with its own terms. JoCode does not operate any model provider.

By default, JoCode also enables a built-in hosted provider that offers free models without an account. Prompts sent to those models go to that provider's service. To turn the free models off, set `JOCODE_DISABLE_FREE_MODELS=1`.

The model catalog (providers and models with their capabilities, limits and prices) ships as a bundled snapshot. By default, the server also refreshes it in the background, about every five minutes, from a hosted catalog service that JoCode does not operate. The refresh downloads the catalog and does not send your prompts or code. Set `JOCODE_DISABLE_MODELS_FETCH=1` to use only the bundled snapshot and any copy already cached, or set `JOCODE_MODELS_URL` to refresh from a different catalog server.

## Permissions, Isolation & Security

JoCode separates **tool-level path authorization**, **shell command approval**, and **OS-level sandboxing**:

- **Tool-level path authorization**: File and search tools (`read`, `write`, `edit`, `patch`, `glob`, `grep`) enforce project-root boundaries both lexically and canonically across symlinks and Windows directory junctions, and raise an `external_directory` permission request before accessing external targets.
- **Shell command approval**: Shell invocations (`shell` / `bash`) are statically scanned for command names, pipelines, substitutions, redirects, `workdir`, and directory navigation (`cd`, `Set-Location`, `ext/..`) before prompting or evaluating rules.
- **No local OS sandbox**: Approved local shell commands run directly under your OS user account without kernel/container sandboxing (`chroot`, Landlock, Seatbelt, or AppContainer). Auto-approve flags (`--auto`) and **Auto-accept permissions** permit matching commands to run directly on your host machine.

Each of these checks produces a permission request that is evaluated against ordered permission rules. The last matching rule allows the request, asks you or denies it, and a request that no rule matches asks. The default rules allow everything except reading `.env` files, which asks first, so by default a path outside the project or a shell command is allowed without a prompt. To require approval, add `ask` or `deny` rules with the `permissions` setting in your JoCode configuration.

For HTTP filesystem endpoint boundaries (`/api/fs/*`) and full details, see [docs/security/PERMISSIONS_AND_ISOLATION.md](./docs/security/PERMISSIONS_AND_ISOLATION.md). To report a vulnerability, follow [SECURITY.md](./SECURITY.md).

## Project Status

JoCode is under active development. Current limitations:

- No prebuilt releases, installers or package-manager distributions are published. Build JoCode from source, or build the Windows CLI locally as described above.
- Self-update is unavailable because no JoCode update feed is configured. To update, pull the latest source, rebuild and reinstall.
- The service deployments under `services/` (website, data site, file hosting, update service and legacy API) are inherited code. Their deployment workflows do not run in this repository, and JoCode does not operate these services.
- The native Rust CLI in `packages/cli-rs` is a preview and does not ship yet.
- Agents run shell commands without an OS-level sandbox (see above).

## Issues & Contributing

Bug reports, feedback, and pull requests for JoCode belong in this repository:

- Issues & feedback: [github.com/Claven07/JoCode/issues](https://github.com/Claven07/JoCode/issues)
- Contributing guide: [CONTRIBUTING.md](./CONTRIBUTING.md)
- Security reports: [SECURITY.md](./SECURITY.md)

## License

JoCode is distributed under the MIT License. See [LICENSE](./LICENSE) for the full license text and copyright notice.

Third-party components keep their own licenses and notices in the codebase, including the SIL Open Font License for the OpenMono font ([OpenMono-OFL.txt](./packages/app/public/assets/OpenMono-OFL.txt)).

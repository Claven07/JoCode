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

**JoCode** is an independent, open-source AI coding agent workspace. It runs interactive coding-agent sessions with diff inspection, file navigation, terminal sessions and support for many model providers.

JoCode includes a terminal interface (TUI), a web app and an Electron desktop app, all backed by a local JoCode server.

## Development

There are no prebuilt JoCode releases yet, so run JoCode from source. It needs the Bun version named in the `packageManager` field of [package.json](./package.json), or newer. Install dependencies from the repository root:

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

### Windows Standalone CLI

Build the standalone Windows x64 CLI executable and portable ZIP archive (see [docs/release/WINDOWS_INSTALLATION_GUIDE.md](./docs/release/WINDOWS_INSTALLATION_GUIDE.md) and [docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md](./docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md) for installation, prerequisites, and verification):

```powershell
$env:NODE_OPTIONS = "--max-old-space-size=4096"
bun --cwd packages/cli run build:windows
bun --cwd packages/cli run package:windows
```

After the Windows build completes, install the CLI for your user from the repository's locally generated build directory, `packages\cli\dist\windows-x64`. The script installs to `%LOCALAPPDATA%\Programs\JoCode` without admin rights, and the installed CLI runs without Bun:

```powershell
powershell -ExecutionPolicy Bypass -File .\packages\cli\script\install.ps1 -SourceDir .\packages\cli\dist\windows-x64 -AddToPath
```

### Checks

Run lint and type checks:

```bash
bun run check
```

## Agents & Architecture

JoCode has two built-in agents you can switch between during a session, with `Shift+Tab` in the terminal interface or `Mod+.` in the web app:

- **build** — Default full-access development agent for reading, editing, and running commands
- **plan** — Read-only analysis and exploration agent for reviewing codebases and planning changes

JoCode also includes a **general** subagent for multi-step search and parallel tasks. You don't switch to it; you invoke it by mentioning `@general` in a message.

## Model Providers

JoCode sends your prompts and code context to the model provider you use, such as Anthropic, OpenAI, OpenCode Console or OpenCode Go. Each provider is a separate service with its own terms. JoCode does not run any of them; OpenCode Console and OpenCode Go are services of the OpenCode project.

JoCode enables OpenCode's free models by default, without an account. To turn them off, set `JOCODE_DISABLE_FREE_MODELS=1`.

## Permissions, Isolation & Security

JoCode separates **tool-level path authorization**, **shell command approval**, and **OS-level sandboxing**:

- **Tool-level path authorization**: File and search tools (`read`, `write`, `edit`, `patch`, `glob`, `grep`) enforce project-root boundaries both lexically and canonically across symlinks and Windows directory junctions, requiring `external_directory` approval before accessing external targets.
- **Shell command approval**: Shell invocations (`shell` / `bash`) are statically scanned for command names, pipelines, substitutions, redirects, `workdir`, and directory navigation (`cd`, `Set-Location`, `ext/..`) before prompting or evaluating rules.
- **No local OS sandbox**: Approved local shell commands run directly under your OS user account without kernel/container sandboxing (`chroot`, Landlock, Seatbelt, or AppContainer). Auto-approve flags (`--auto`) and **Auto-accept permissions** permit matching commands to run directly on your host machine.

For HTTP filesystem endpoint boundaries (`/api/fs/*`) and full details, see [docs/security/PERMISSIONS_AND_ISOLATION.md](./docs/security/PERMISSIONS_AND_ISOLATION.md).

## Issues & Contributing

Bug reports, feedback, and pull requests for JoCode belong in this repository:

- Issues & feedback: [github.com/Claven07/JoCode/issues](https://github.com/Claven07/JoCode/issues)
- Contributing guide: [CONTRIBUTING.md](./CONTRIBUTING.md)
- Security reports: [SECURITY.md](./SECURITY.md)

## Upstream Attribution & License

JoCode is derived from [OpenCode](https://github.com/anomalyco/opencode), an open-source AI coding agent released under the MIT License. JoCode is distributed under the same [MIT License](./LICENSE), which keeps OpenCode's original copyright notice: `Copyright (c) 2025 opencode`.

JoCode is an independent project. It is not built, maintained or endorsed by, or affiliated with, OpenCode or Anomaly Innovations, Inc.

Third-party license notices are kept in the codebase, including the SIL Open Font License for the OpenMono font ([OpenMono-OFL.txt](./packages/app/public/assets/OpenMono-OFL.txt)).

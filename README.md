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

---

## Overview

**JoCode** is an independent coding-agent web workspace derived from the open-source OpenCode codebase. It provides a browser-based session workspace for interactive coding agents, diff inspection, file navigation, terminal sessions, and multi-provider model integrations.

> [!NOTE]
> **Independent Project Notice:** JoCode is an independent derivative project and is **not** built, maintained, endorsed, or affiliated with OpenCode or Anomaly Innovations, Inc. All third-party AI providers (such as OpenCode Zen, OpenCode Go, Anthropic, OpenAI, etc.) remain separate external services.

## Development

### Web Application

Run the JoCode web application locally from the repository root:

```bash
bun install
bun --cwd packages/app dev
```

Build the web application:

```bash
bun --cwd packages/app build
```

Build the standalone Windows x64 CLI executable and portable ZIP archive (see [docs/release/WINDOWS_INSTALLATION_GUIDE.md](./docs/release/WINDOWS_INSTALLATION_GUIDE.md) and [docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md](./docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md) for installation, prerequisites, and verification):

```powershell
$env:NODE_OPTIONS = "--max-old-space-size=4096"
bun --cwd packages/cli run build:windows
bun --cwd packages/cli run package:windows
```

Windows user installation from an extracted portable build (`%LOCALAPPDATA%\Programs\JoCode`, no admin rights or Bun required):

```powershell
powershell -ExecutionPolicy Bypass -File .\packages\cli\script\install.ps1 -SourceDir .\packages\cli\dist\windows-x64 -AddToPath
```

Run checks:

```bash
bun run check
```

## Agents & Architecture

JoCode includes built-in agent workflows you can switch between during a session:

- **build** — Default full-access development agent for reading, editing, and running commands
- **plan** — Read-only analysis and exploration agent for reviewing codebases and planning changes
- **general** — General subagent for multi-step search and parallel tasks (`@general`)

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

## Upstream Attribution & License

JoCode is built on [OpenCode](https://github.com/anomalyco/opencode), released under the [MIT License](./LICENSE) (`Copyright (c) 2025 opencode`).

All existing MIT license notices, third-party open-source attribution notices, and the SIL Open Font License ([OpenMono-OFL.txt](./packages/app/public/assets/OpenMono-OFL.txt)) are preserved across the codebase.

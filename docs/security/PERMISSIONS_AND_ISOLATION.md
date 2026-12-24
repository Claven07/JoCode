# JoCode Permissions, Project Isolation & Security Model

JoCode separates **tool-level path authorization**, **shell command approval**, and **OS-level sandboxing**. Understanding the boundary between these layers is essential when reviewing prompts or enabling `--auto` / auto-accept settings.

---

## 1. Three Distinct Control Layers

### A. Tool-level Path Authorization (`read`, `edit`, `write`, `patch`, `glob`, `grep`, `external_directory`)

- Built-in file and search tools resolve target paths against the active session / project location (`FileAccess`).
- On local host filesystems (`localFiles`), JoCode canonicalizes paths across symbolic links, Windows NTFS directory junctions, nested symlink chains, and broken/prospective targets before authorization decisions are made, and re-verifies containment immediately before filesystem I/O (`FileAccess.verifyTarget` / `FileAccess.ioTarget`).
- Paths resolving inside the active project directory or worktree follow normal tool permission rules (`read`, `edit`, `glob`, `grep`).
- Paths resolving outside the active project—including symlinks or directory junctions targeting external directories or other projects—require explicit `external_directory` approval before the operation proceeds.

### B. Shell Command Approval (`shell` / `bash`)

- Shell commands undergo static command and path scanning (`ShellParse` / `ShellPermissions`) before execution:
  - Extracts invoked command names, pipelines, substitutions, and redirections for `shell` rule matching.
  - Checks explicit `workdir` values and static directory-change operands (`cd`, `chdir`, `pushd`, `popd`, `Set-Location`, including intermediate path segments preceding `..` such as `cd ext-dir/..`) against `external_directory` rules.
  - Commands using dynamic or unanalyzable shell syntax fall back to full-command approval plus wildcard `external_directory` (`*`), or fail closed when a `shell` deny rule could be bypassed.
- **Important limitation**: Shell approval evaluates the command string and directory navigation statically. Once a shell command is approved, JoCode does not intercept every arbitrary non-`cd` command argument or child script (for example `cat`, `python`, `node`, or OS kernel `open()` calls following symlinks).

### C. OS-Level Sandboxing (Not Guaranteed on Local Hosts)

- **Local host execution is NOT OS-sandboxed**: JoCode does **not** isolate local `shell` subprocesses inside `chroot`, Linux namespaces/Landlock, macOS Seatbelt profiles, or Windows AppContainers.
- Any approved local shell command (or command permitted via `--auto` or per-project **Auto-accept permissions**) executes directly with your host OS user account's full filesystem, process, and network privileges.
- OS-level filesystem isolation applies only when sessions run inside an explicitly configured remote or sandboxed `Environment` driver rather than the local host machine.

---

## 2. HTTP Filesystem API Boundaries

JoCode runs one authenticated multi-project API server (bound to `127.0.0.1` by default, with HTTP Basic / pairing session authentication when configured, and cross-site / CORS origin enforcement in `RequestSite.middleware`). Endpoints accept a `location[directory]` query parameter or an `x-opencode-directory` header (a URL-encoded path; the query parameter wins when both are present, and the header name keeps its legacy product prefix because it is the only directory header the server reads, as defined in `packages/server/src/location.ts`), defaulting to the server process working directory and reject missing directories, regular files, relative paths, and NUL bytes with `404 LocationNotFoundError`.

| Endpoint / Method | Confinement & Purpose |
| --- | --- |
| `FileSystem.read` (`GET /api/fs/read/*`) | Strictly confined both lexically and canonically (`realpath`) to `location.directory`. External paths, `..` traversals, broken links, and symlinks/junctions escaping the active location return `404 FileNotFoundError`. Served with `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff`, and a sandboxed `Content-Security-Policy`. `POST /api/experimental/fs/watch` enforces the same read confinement. |
| `FileSystem.write` (`POST /api/experimental/fs/write`) | Confined both lexically and canonically (including symlinks and junctions) to either the active `location.directory` or the server's temporary staging directory (`Global.tmp` / `/api/info` `paths.tmp`, used for composer attachment uploads). Cross-project writes, arbitrary external paths, and symlink/junction escapes fail with `403 ForbiddenError` (invalid path syntax returns `400 InvalidRequestError`). |
| `FileSystem.list` (`GET /api/fs/list`) | Intentionally allows browsing parent, sibling, and external directories relative to an active `Location` so the desktop/web project picker, TUI directory autocomplete, and worktree inspection work without booting a full `Location` + MCP process for every folder opened. Returns direct entry names and types (`file` or `directory`) only, omits symlink entries, and never reads file contents. |
| `FileSystem.find` (`GET /api/fs/find`) | Recursively searches indexed files and directories scoped strictly within the active `location.directory`. |

---

## 3. Practical Guidance

- Prefer dedicated `read`, `write`, `edit`, `patch`, `glob`, and `grep` tools over `shell` when working with untrusted repositories so path-level `external_directory` controls apply cleanly.
- Review inspected `shell` commands before choosing **Allow always** or enabling `--auto` / **Auto-accept permissions**, since local shell processes execute directly under your host user permissions without an OS kernel sandbox.

# JoCode

This is an index of core JoCode concepts. JoCode is built from the OpenCode V2
codebase, with its own JoCode package, executable, configuration defaults, and
runtime identity. It keeps selected upstream-compatible interfaces for existing
users and integrations.

Use the upstream documentation at <https://opencode.ai/docs/> as the technical
reference for inherited behavior. These are upstream OpenCode docs, not a
claim that JoCode is operated by or officially documented by the upstream
project. Follow links from that page for detail, or fetch
<https://opencode.ai/docs/llms.txt> to find the right page.

## Product and compatibility policy

- Refer to the product as **JoCode** in user-facing explanations.
- Prefer the `jocode` executable in commands and examples.
- JoCode prefers `jocode.json(c)`, `.jocode/`, `~/.config/jocode/`,
  `~/.local/share/jocode/`, and `JOCODE_*` environment variables.
- On first start JoCode copies OpenCode's database into its own, without saved
  logins, and never changes the original.
- OpenCode's config files contribute only preferences and restrictions (deny and
  ask rules). Add its plugins, agents, commands, skills, MCP servers, providers
  or granted permissions to a JoCode config to use them. OpenCode's passwords and
  remote access settings are not used.
- Other `OPENCODE_*` variables still work when the `JOCODE_*` one is unset,
  except passwords, `OPENCODE_CONFIG*`, the model catalog and repository clone
  overrides, and `OPENCODE_DB`, which only names the database to copy.
- Keep external OpenCode provider names and existing persisted desktop identifiers where they are compatibility
  contracts. Existing `opencode://` deep links remain supported; new Code Mode examples use `jocode://`. Do not
  present compatibility identifiers as JoCode's product name.

Answer for the inherited V2 behavior. Use <https://opencode.ai/docs/> as the
technical reference, and do not use web search when those docs cover the
question. Consult <https://opencode.ai/v1/docs/> only when the user asks about
V1 or as migration input, and still produce V2 output unless they ask for V1.
<https://opencode.ai/config.json> still accepts deprecated V1 fields; never
recommend fields it marks deprecated. If V2 docs are missing or contradictory,
say so instead of falling back to V1.

## [CLI](https://opencode.ai/docs/cli)

Terminal and TUI preferences (`run`, `mini`, themes, input, sessions, tabs,
diffs, alerts, keybindings, terminal plugins, debugging) live in
`~/.config/jocode/cli.json` (or `$XDG_CONFIG_HOME/jocode/cli.json`). Existing
`~/.config/opencode/cli.json` values are read during migration, without their
plugins. There is no project-local CLI config. `JOCODE_CLI_CONFIG_CONTENT`
merges inline JSON over it; the former `OPENCODE_CLI_CONFIG_CONTENT` variable is
also accepted, without its plugins. Most settings are under `Ctrl+P` →
**Open settings**.

- [CLI settings](https://opencode.ai/docs/cli/config): terminal-only settings;
  do not put these in `opencode.json(c)`.
- [Keybinds](https://opencode.ai/docs/cli/keybinds): configured under
  `keybinds` in `cli.json` (`keybinds.leader` for the leader key,
  `leader.timeout` for timing; values can be a string, string array, or object
  with `preventDefault`; disable with `"none"` or `false`). Never guess
  command IDs, defaults, or key syntax.

## [Configuration](https://opencode.ai/docs/config)

Server and project configuration uses JSON or JSONC with the upstream-compatible
schema. JoCode has no hosted schema endpoint yet, so this technical schema URL
remains an explicit upstream dependency:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
}
```

Global config lives at `~/.config/jocode/jocode.json(c)`. Project config can
live in any directory as `jocode.json(c)` or `.jocode/jocode.json(c)`. Existing
`opencode.json(c)` and `.opencode/opencode.json(c)` files remain readable. When
both names exist at the same scope, JoCode files load later and take precedence;
preserve the old file until its settings have been migrated and verified.

Discovery walks from the filesystem root down to the current working
directory, merging direct `jocode.json(c)` files and then `.jocode/jocode.json(c)`
files. Legacy OpenCode files are read after JoCode files at the same scope,
and both override global config.

Common fields: `model`, `default_agent`, `permissions`, `agents`,
`commands`, `plugins`, `providers`, `mcp`, `skills`, `instructions`,
`references`, `formatter`, `lsp`.

Config changes apply live without a restart; JoCode watches config files and
reloads agents, commands, skills, MCP servers, and plugins on save (and the TUI
watches `cli.json`). Use `/reload` to force a full reload. Don't tell the
user to restart JoCode after config edits.

Preserve unrelated settings when editing, never guess field shapes, and keep
`$schema` in examples without fetching it as a V2 reference.

## [MCP servers](https://opencode.ai/docs/mcp-servers)

Configured under `mcp.servers`. Prefer the CLI so unrelated config is
preserved; pass `--global` unless the user wants project-local config:

```sh
jocode mcp add <name> --global --url <remote-url>
jocode mcp list
```

Remote servers use OAuth by default. If `mcp list` shows a server needs auth,
tell the user to run `/mcps`, select it, and sign in. Do not run
`jocode mcp auth` through the shell tool (its interactive auth link can be
hidden). Report the server as awaiting sign-in until status confirms connected.

Do not ask for or store an API key when OAuth is supported. For header-based
auth, use `{env:MCP_API_KEY}` instead of inline secrets.

## [V1 to V2 migration](https://opencode.ai/docs/migrate-v1)

V1 config files and `.opencode/` definitions remain compatible; only the
server API and plugin API have breaking changes. Converting to native V2 config
is optional. When asked to migrate, inspect the full config, preserve behavior
and unrelated settings, and for plugins also follow the
[plugins guide](https://opencode.ai/docs/build/plugins). If non-API V1
functionality fails in V2, use the `report` skill to file a compatibility bug.

## [Plugins](https://opencode.ai/docs/build/plugins)

Covers hooks, transforms, tools, plugin context, and package entrypoints. Also
see [CLI plugins](https://opencode.ai/docs/build/plugins/cli) for TUI
extensions and [RPC](https://opencode.ai/docs/build/plugins/rpc) for custom
methods and events shared across plugins or clients.

## [Service](https://opencode.ai/docs/troubleshooting#check-the-background-service)

Clients such as the TUI connect to a shared background service that owns
sessions, config, plugins, permissions, and tool execution. It starts
automatically; only restart it if stuck or unhealthy, not for config changes:

```sh
jocode service restart
jocode service status
```

## [API](https://opencode.ai/docs/api)

The server exposes an HTTP API described at `/openapi.json` (and published at
<https://opencode.ai/docs/openapi.json>).

Use your built-in tools first (including `tools.opencode.*` and other Code
Mode namespaces in `search(...)`). Only fall back to `jocode api` for things
they do not cover; it handles service discovery and auth and accepts either
`<method> <path>` or an OpenAPI operation ID:

```sh
jocode api get /api/info
jocode api post /api/example --data '{"key":"value"}'
jocode api get /api/example --header 'X-Example:value'
```

Request bodies default to `Content-Type: application/json`. When connected to
an explicit server, reuse its configured server and auth context.

## [Client](https://opencode.ai/docs/build/client)

`@jocode/client` is the generated TypeScript HTTP client. The default
entrypoint exposes Promise-based resource clients and async iterables for
streams; `@jocode/client/effect` exposes typed Effects, Streams, decoded
schemas, and a `Service` API for managing the local background service from
Node. These package names are internal compatibility identifiers.

## [SDK](https://opencode.ai/docs/build/sdk)

Embeds JoCode in-process without an HTTP listener. See the
[Effect SDK](https://opencode.ai/docs/build/sdk/effect) and
[Cloudflare Durable Objects SDK](https://opencode.ai/docs/build/sdk/cloudflare)
guides.

## [Troubleshooting](https://opencode.ai/docs/troubleshooting)

First determine whether the problem is in the client, shared server, or one
project:

- Check `jocode service status` and `jocode api get /api/info`.
- Run `jocode --standalone` (private server) to isolate shared-service issues.
- Inspect the JoCode data directory
  `~/.local/share/jocode/log/jocode.log` (`role=cli` for client
  startup, `role=server` for sessions, providers, plugins, permissions, tools).
- Reproduce once with `JOCODE_LOG_LEVEL=DEBUG` when normal logs aren't enough;
  the former `OPENCODE_LOG_LEVEL` variable remains a fallback.
- Do not delete or edit the database, service registration, or service config
  while diagnosing; back up persistent data before inspecting externally.
- Redact API keys, auth headers, prompts, file contents, and other sensitive
  data before sharing diagnostics.

import { describe, expect, test } from "bun:test"
import path from "path"

// Markdown documentation presents JoCode as an independent project, so it must not name the inherited upstream
// product, its hosted services, its organization or its domains. License notices are a separate contract, checked
// at the end of this file.
const root = path.resolve(import.meta.dir, "../../..")
const prohibited = /opencode|anomalyco|anomaly innovations|anoma\.ly|opncd\.ai/i

// Markdown this check skips. Each entry needs an owner decision or a code change before it can be cleaned.
const skipped = [
  // The inherited upstream website and its docs, and the translator prompt written for them.
  "services/site/",
  ".jocode/agent/translator.md",
  // Built-in prompts that packages/core imports as text; editing them changes runtime behavior.
  "packages/core/src/plugin/skill/",
  "packages/core/src/tool/plugin/codemode-agents.md",
]

// Identifiers that are still the only working names in code, configuration or third-party packages. Remove a token
// once the code renames it.
const identifiers: Record<string, string[]> = {
  // Model pins of the bundled hosted provider in command frontmatter.
  ".jocode/command/commit.md": ["model: opencode/"],
  ".jocode/command/issues.md": ["model: opencode/"],
  ".jocode/command/translate.md": ["model: opencode/"],
  // Export, module path, API-key variable and default base URLs of the hosted inference gateway client.
  "packages/ai/README.md": [
    "`opencode()`",
    "`@jocode/ai/providers/opencode`",
    "OPENCODE_API_KEY",
    "import { opencode }",
    "opencode({",
    "`src/providers/opencode.ts`",
    "https://opencode.ai/inference/",
    "  opencode,",
    "opencode().decision",
    "(`opencode`)",
  ],
  // Test, benchmark and drive-tool variables and fixture names that code reads under these names only.
  "packages/app/e2e/stability/README.md": ["OPENCODE_STABILITY_CAPTURE"],
  "packages/app/perf/README.md": [
    "snapshot.ts medium opencode",
    "OPENCODE_PERF_SESSION",
    "`opencode-beta`",
    "`opencode`",
    "app:opencode",
  ],
  "packages/cli-rs/AGENTS.md": ["OPENCODE_RS_", "`opencode`"],
  "packages/cli-rs/docs/testing.md": [
    "OPENCODE_RS_",
    "`opencode.notifications`",
    "OPENCODE_DRIVE",
    "OPENCODE_PORTS_DIR",
    "OPENCODE_PORTS_ONLY",
  ],
  "packages/cli-rs/docs/plugins.md": [
    "`.opencode/plugins`",
    "`opencode.*`",
    "OPENCODE_JS_HOST_TRACE",
    "`opencode.log`",
    "`opencode-local.log`",
  ],
  "script/drive/subagent-eviction.md": [
    "opencode-drive",
    "OPENCODE_DRIVE_DB",
    "OPENCODE_DRIVE_MEDIA_DIR",
    "OPENCODE_DEV",
  ],
  // Built-in plugin, command and symbol IDs, project plugin directories and runtime messages.
  "packages/cli-rs/docs/plugin-abi.md": ["`opencode.plugins`", "`opencode.diffs`", 'Symbol.for("opencode.carrier")'],
  "packages/cli-rs/parity/deviations/D131-update-command.md": ["`opencode.update`"],
  "packages/cli-rs/parity/deviations/F16-plugin-manager-fallback.md": ["opencode.plugins"],
  "packages/cli-rs/parity/deviations/F16-project-plugin-approval.md": ["`.opencode/plugins`"],
  "packages/cli-rs/parity/deviations/F16-typescript-plugins-skipped.md": [
    "not in opencode's package cache",
    "`opencode.…`",
    "`.opencode/plugins`",
    "OPENCODE_PLUGIN_JS",
  ],
  "packages/plugin-browser/README.md": ["-opencode.browser"],
  // Code blocks that script/sdk-docs.ts requires to match packages/gui-plugins/src/pairing/main.ts.
  "packages/gui-plugins/README.md": ['"opencode.settings"', "`opencode pair --remote`", 'cli.command[0] ?? "opencode"'],
  // On-disk and IPC names of the PTY service, kept so upgraded clients find running daemons.
  "packages/process-daemon/README.md": [
    "/opencode/pty",
    "/tmp/opencode-pty-<uid>/",
    "opencode-pty-<uid>",
    "\\\\.\\pipe\\opencode-pty-<instance_id>",
    ".local\\state\\opencode\\pty",
  ],
  "packages/process-daemon/SPEC.md": ["/opencode/pty"],
  // Names of third-party plugin packages used as compatibility test cases.
  "packages/cli-rs/parity/deviations/F16-plugin-storage-keys.md": ["opencodebar"],
  "packages/cli-rs/parity/deviations/F16-v2-compat-layer.md": [
    "@davidaayers/opencode-codex-usage-plugin",
    "@encoredigitalgroup/opencode",
    "@slkiser/opencode-quota",
    "@wpro-eng/opencode-config",
    "opencode-dollar-skills",
    "opencode-gpt-live",
    "opencode-landstrip",
    "opencode-plugboard",
    "opencode-quick-quote",
    "opencode-self-improvement",
    "opencode-sesh",
    "opencode-superagent",
    "opencode-task-completion-loop",
    "opencode-vim-navigation",
  ],
  // Names the documentation quotes from code that still reads or writes the legacy-named variables, directories,
  // commands and identifiers.
  "docs/release/WINDOWS_INSTALLATION_GUIDE.md": [
    "\\.config\\opencode",
    "\\.local\\share\\opencode",
    "\\.local\\state\\opencode",
    "opencode.db",
  ],
  "docs/release/WINDOWS_UPDATE_AND_UNINSTALL.md": [
    "\\.config\\opencode",
    "\\.local\\share\\opencode",
    "\\.local\\state\\opencode",
    "opencode.db",
  ],
  "docs/release/WINDOWS_RELEASE_CI.md": ["OPENCODE_DISABLE_AUTOUPDATE", "OPENCODE_DISABLE_MODELS_FETCH"],
  "docs/security/PERMISSIONS_AND_ISOLATION.md": ["x-opencode-directory"],
  "packages/desktop/README.md": ["OPENCODE_*", "`opencode-beta`", "`opencode`", "app:opencode"],
  "packages/cli-rs/README.md": ["OPENCODE_TS_BIN"],
  "packages/cli-rs/parity/deviations/C09-db-channel.md": ["OPENCODE_DISABLE_CHANNEL_DB"],
  "packages/cli-rs/parity/deviations/M04-model-order.md": ["`opencode`"],
  "packages/cli-rs/parity/deviations/T08-devtools-channel.md": ["OPENCODE_CHANNEL"],
  "packages/cli-rs/parity/deviations/T14a-drive-capabilities.md": ["OPENCODE_DRIVE"],
  "sdks/vscode/README.md": ["`opencode`"],
  "services/update/README.md": [
    "`opencode`",
    "`opencode/`",
    "opencode/<channel>/<version>/cli",
    "opencode/<version>",
    "/opencode'",
  ],
  "specs/v2/claude-agent-provider.md": ["mcp__opencode__", "`opencode`"],
  "specs/v2/provider-policy.md": ["jocode.provider.opencode"],
}

describe("markdown branding", () => {
  test("names no inherited upstream product, service, organization or domain", async () => {
    const files = trackedMarkdown().filter((file) => !skipped.some((prefix) => file.startsWith(prefix)))
    const violations = await Promise.all(
      files.map(async (file) => {
        const tokens = identifiers[file] ?? []
        const lines = (await Bun.file(path.join(root, file)).text()).split(/\r?\n/)
        return lines.flatMap((line, index) => {
          const rest = tokens.reduce((text, token) => text.replaceAll(token, ""), line)
          return prohibited.test(rest) ? [`${file}:${index + 1}: ${line.trim()}`] : []
        })
      }),
    )
    expect(violations.flat()).toEqual([])
  })

  test("keeps every exception in use", async () => {
    const files = trackedMarkdown()
    const unusedSkips = await Promise.all(
      skipped.map(async (prefix) =>
        (await matchesAny(files.filter((file) => file.startsWith(prefix)))) ? [] : [prefix],
      ),
    )
    const unusedTokens = await Promise.all(
      Object.entries(identifiers).map(async ([file, tokens]) => {
        const source = Bun.file(path.join(root, file))
        const text = (await source.exists()) ? await source.text() : ""
        return tokens.filter((token) => !text.includes(token)).map((token) => `${file}: ${token}`)
      }),
    )
    expect([...unusedSkips.flat(), ...unusedTokens.flat()]).toEqual([])
  })
})

describe("license notices", () => {
  // The MIT license requires the original copyright notice in every copy, so the branding rule never applies here.
  test("keep the MIT license text and the original copyright notice", async () => {
    const notices = await Promise.all(
      ["LICENSE", "packages/ui/LICENSE", "packages/http-recorder/LICENSE"].map(async (file) => ({
        file,
        text: await Bun.file(path.join(root, file)).text(),
      })),
    )
    expect(
      notices.filter(
        (notice) =>
          !notice.text.includes("Copyright (c) 2025 opencode") ||
          !notice.text.includes("Permission is hereby granted, free of charge"),
      ),
    ).toEqual([])
  })
})

function trackedMarkdown() {
  const result = Bun.spawnSync(["git", "ls-files", "-z", "--", "*.md", "*.mdx"], { cwd: root })
  if (result.exitCode !== 0) throw new Error(`git ls-files failed: ${result.stderr.toString()}`)
  return result.stdout.toString().split("\0").filter(Boolean)
}

async function matchesAny(files: string[]) {
  for (const file of files) {
    if (prohibited.test(await Bun.file(path.join(root, file)).text())) return true
  }
  return false
}

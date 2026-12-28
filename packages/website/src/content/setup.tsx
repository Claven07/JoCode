import type { JSX } from "solid-js"
import { links } from "../site"

// Run-from-source instructions, shared by the home page tabs and the getting started page. Each command here comes from
// the repository README; the Windows helper steps follow docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md.
export type Setup = {
  id: string
  label: string
  /** Short name for the home page tabs, so all of them fit a phone screen. */
  tab: string
  blocks: { title: string; code: string }[]
  note: JSX.Element
}

export const setups: Setup[] = [
  {
    id: "terminal",
    label: "Terminal",
    tab: "Terminal",
    blocks: [
      {
        title: "Install and run",
        code: "git clone https://github.com/Claven07/JoCode.git\ncd JoCode\nbun install\nbun dev path/to/your/project",
      },
    ],
    note: (
      <>
        Then type <code>/connect</code> to add a provider and <code>/models</code> to pick a model. Use{" "}
        <code>bun dev .</code> to try JoCode on its own source.
      </>
    ),
  },
  {
    id: "web",
    label: "Web app",
    tab: "Web app",
    blocks: [
      { title: "First terminal: the server", code: "bun dev serve --port 4096" },
      { title: "Second terminal: the web app", code: "bun --cwd packages/app dev" },
    ],
    note: (
      <>
        Open the address the second command prints. On the Connect to a server screen, choose Use password and enter the
        one the server printed.
      </>
    ),
  },
  {
    id: "windows",
    label: "Windows build",
    tab: "Windows",
    blocks: [
      {
        title: "PowerShell, from the repository root",
        code: 'Push-Location packages/process-daemon\ncargo build --locked --release\nPop-Location\n$env:JOCODE_PTY_BIN = (Resolve-Path packages/process-daemon/target/release/jocode-pty.exe).Path\n$env:NODE_OPTIONS = "--max-old-space-size=4096"\nbun run --cwd packages/cli build:windows\nbun run --cwd packages/cli package:windows\npowershell -ExecutionPolicy Bypass -File .\\packages\\cli\\script\\install.ps1 -SourceDir .\\packages\\cli\\dist\\windows-x64 -AddToPath',
      },
    ],
    note: (
      <>
        This builds <code>jocode.exe</code> with its terminal helper, <code>jocode-pty</code>, and installs it for your
        user without admin rights. The helper also needs Rust (through rustup), Zig 0.16.0 and the Visual Studio C++
        build tools; see the{" "}
        <a href={links.windowsStandalone} class="link">
          standalone build guide
        </a>
        . Open a new terminal, then run <code>jocode</code>. The executable is unsigned, so SmartScreen may warn you.
      </>
    ),
  },
]

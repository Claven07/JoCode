# VS Code extension

> [!IMPORTANT]
> **Status: inherited, not adapted for JoCode.** The manifest (`package.json`) still carries the upstream
> extension's name, display name, publisher, repository and command titles, and `src/extension.ts` starts the CLI by
> typing the legacy-named command `opencode` into an integrated terminal that it also names `opencode`. JoCode's
> standalone Windows installer installs `jocode.exe` as its only executable, so after a standalone install there is
> no `opencode` command for the extension to run. The command exists when the CLI package's `bin` entries are linked
> from a source checkout. No workflow under `.github` and no script under `script` builds or publishes the extension.

A Visual Studio Code extension that runs the CLI in an integrated terminal next to your editor.

## Features

The current source provides these commands and keybindings (as declared in `package.json`):

- **Quick Launch** (`Cmd+Esc` on macOS, `Ctrl+Esc` on Windows and Linux): open the CLI in a split terminal view, or
  focus the existing terminal session if one is already running.
- **New Session** (`Cmd+Shift+Esc` on macOS, `Ctrl+Shift+Esc` on Windows and Linux, or the button in the editor title
  bar): start a new terminal session, even if one is already open.
- **File Reference Shortcuts** (`Cmd+Option+K` on macOS, `Ctrl+Alt+K` on Windows and Linux): insert a reference to the
  active file into the extension's terminal, with the selected line range when there is a selection, for example
  `@File#37-42`. It does nothing when another terminal is active.

## Support

Report problems with the code in this repository at https://github.com/Claven07/JoCode/issues.

## Development

1. `code sdks/vscode` - Open the `sdks/vscode` directory in VS Code. **Do not open from repo root.**
2. `bun install` - Run inside the `sdks/vscode` directory.
3. Press `F5` to start debugging - This launches a new VS Code window with the extension loaded.

#### Making Changes

`tsc` and `esbuild` watchers run automatically during debugging (visible in the Terminal tab). Changes to the extension are automatically rebuilt in the background.

To test your changes:

1. In the debug VS Code window, press `Cmd+Shift+P`
2. Search for `Developer: Reload Window`
3. Reload to see your changes without restarting the debug session

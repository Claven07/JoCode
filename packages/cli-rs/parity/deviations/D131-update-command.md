# D131: no "Update JoCode" command

## TypeScript

The CLI always hands the TUI an updater (`packages/cli/src/commands/handlers/default.ts:126-141`), so `app.tsx`
registers `opencode.update` ("Update JoCode", `/update`, `app.tsx:1121-1131`) and the palette lists it under
System.

## Rust

The TUI registers `opencode.update` only once something sets an update source
(`crates/tui/src/features/update_notification.rs` `set_source`), and the CLI sets none: the palette has no "Update
JoCode" and `/update` is not a command. The update notice and dialog exist and run under tests.

## Reason

The native client has no updater of its own yet: `jocode-native upgrade` upgrades nothing and says how the build is
updated (D01), and the D.2 update flow replaces it. Driven by `parity/scenarios/D131/palette.pty.ts` (checkpoint
`update`, at most two lines; the result row differs in one).

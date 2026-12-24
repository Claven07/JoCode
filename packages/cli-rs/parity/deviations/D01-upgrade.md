# D01: `upgrade` upgrades nothing

TypeScript: `jocode upgrade` (alias `update`) updates the TypeScript CLI it is.

Rust: `jocode-native upgrade` never delegates and upgrades nothing (`crates/cli/src/commands/upgrade.rs`). Its
flags (`--method`, the version argument) parse as in TS, with TS's errors (P-CLI `D.1/upgrade-bad-method`). Past
them, it prints one message on stderr for the build it detects, and exits 1:

| Build | Message |
| --- | --- |
| A preview build (version `0.0.0-native-<run>`) | `This JoCode native CLI preview has no configured update feed. Update the native binary through the same distribution source that installed it.` |
| A source build (version `local`) | `This JoCode native CLI is a source build; rebuild it to update it.` |
| Any other build | `This JoCode native CLI has no configured updater. Update the native binary through the same distribution source that installed it.` |

A `jocode` on `PATH` or named by `JOCODE_TS_BIN` is a separate TypeScript install, and `upgrade` never runs it.
Those lookups only find the binary that starts a server and runs the other delegated commands (D.1).

After both binaries are replaced (for example by reinstalling), the background service still runs the old
version. The next `jocode-native` (TUI) or `jocode-native mini` restarts it on the new bundled binary, as TS's
client does after `jocode upgrade` (`S03-never-replace`).

Reason: the user decided (native-upgrade, after U8 of dx-fresh) that `jocode-native upgrade` must not upgrade
something else. Delegating to a `jocode` on `PATH` or in `JOCODE_TS_BIN` would update a separate install. In the
bundled layout users start everything through the bundled `jocode`, so the client running `jocode upgrade` would be
the client asking the server binary to replace the client: that is circular, and on Windows it cannot replace a
running `jocode-native.exe`. JoCode has no native release feed configured, so packaged builds fail closed. The D.2
update flow replaces this.

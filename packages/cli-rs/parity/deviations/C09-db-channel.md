# C09: the database name in `debug paths`

TypeScript: `databasePath` names the file after the channel embedded at build time (`version.ts`):
`jocode.db` for `latest`, `dev`, `beta`, `next`, and `prod`, else `jocode-<channel>.db`. A build run from
source has channel `local`, so it prints `jocode-local.db`.

Rust: the same rule, `JOCODE_DB` and `JOCODE_DISABLE_CHANNEL_DB` included, but the channel is read at run
time: `JOCODE_CHANNEL`, else `latest`. Without the variable it prints `jocode.db`, the
database of a released client.

Reason: the Rust client has no build channel, and `latest` is the channel whose service and
database it uses by default. The P-CLI scenario `C.1/debug-paths` sets `OPENCODE_DISABLE_CHANNEL_DB=1`, the legacy
name that both clients still read, so both sides print `jocode.db`.

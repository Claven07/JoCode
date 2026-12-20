#!/bin/sh
# Runs jocode-native against the elected JoCode background service, as the root `dev:live` does for the
# TypeScript TUI: the dev storage channel, the service's URL, and its private password.
#
# Usage: script/live.sh [jocode-native arguments...]
set -eu

rs=$(cd "$(dirname "$0")/.." && pwd)
server=$(jocode service status)
JOCODE_PASSWORD=$(jocode service get password)
JOCODE_TUI_CHANNEL=dev
export JOCODE_PASSWORD JOCODE_TUI_CHANNEL
# Builds from the workspace so cargo reads .cargo/config.toml, then runs in the caller's directory.
(cd "$rs" && cargo build --quiet --bin jocode-native)
exec "$rs/target/debug/jocode-native" "$@" --server "$server"

// Installs the locally built JoCode CLI into a WSL distribution.

export function quote(value: string) {
  return `'${value.replaceAll("'", "'\\''")}'`
}

function requireVersion(version: string) {
  if (version !== "local" && !/^[0-9][a-zA-Z0-9.+-]*$/.test(version)) throw new Error(version)
  return version
}

export function discoverScript() {
  return `cli="$(command -v jocode || true)"
if [ -z "$cli" ] && [ -x "$HOME/.jocode/bin/jocode" ]; then cli="$HOME/.jocode/bin/jocode"; fi
if [ -n "$cli" ]; then printf '%s\\n' "$cli"; fi
`
}

export function versionScript(command: string) {
  return `if [ -x ${command} ]; then ${command} --version 2>/dev/null || true; fi\n`
}

export function parseVersion(output: string) {
  const line = output
    .split(/\r?\n/)
    .find((line) => line.trim())
    ?.trim()

  if (!line) return null
  const marker = line.lastIndexOf(" v")
  const version = marker === -1 ? line : line.slice(marker + 2)
  if (!version) throw new Error("JoCode CLI did not provide a version")
  return version
}

export function installScript(input: { version: string; binary?: string }) {
  const version = requireVersion(input.version)
  if (!input.binary) throw new Error("JoCode WSL installation requires a locally built JoCode binary")

  return `set -eu
destination="$HOME/.jocode/bin/jocode"
mkdir -p "$(dirname "$destination")"
cp ${input.binary} "$destination"
chmod 755 "$destination"
test "$("$destination" --version | awk '{print $NF}' | sed 's/^v//')" = ${quote(version)}
`
}
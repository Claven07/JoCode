export const available = true

export async function resolveBinary() {
  return process.env.JOCODE_PTY_BIN ?? process.env.OPENCODE_PTY_BIN ?? "jocode-pty"
}

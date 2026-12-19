export type Policy = "disable" | "notify" | "auto"
export type Action = "none" | "notify" | "auto"

const maximumComponent = "9007199254740991"
const versionPattern =
  /^v?([0-9]+)\.([0-9]+)\.([0-9]+)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/

export function action(current: string, latest: string, policy: Policy): Action {
  if (policy === "disable") return "none"
  const currentVersion = parseReleaseVersion(current)
  const latestVersion = parseReleaseVersion(latest)
  if (!currentVersion || !latestVersion) return "none"
  if (compareReleaseVersions(currentVersion, latestVersion) >= 0) return "none"
  return policy
}

export function parseReleaseVersion(input: string) {
  if (input.length > 256) return
  const match = input.trim().match(versionPattern)
  if (!match) return
  if ([match[1], match[2], match[3]].some(invalidComponent)) return
  if (
    match[4]
      ?.split(".")
      .some((identifier) => identifier.length > 1 && identifier.startsWith("0") && /^[0-9]+$/.test(identifier))
  )
    return
  return {
    major: match[1],
    minor: match[2],
    patch: match[3],
    core: `${match[1]}.${match[2]}.${match[3]}`,
    prerelease: match[4]?.split(".") ?? [],
  }
}

export function compareReleaseVersions(
  current: NonNullable<ReturnType<typeof parseReleaseVersion>>,
  latest: NonNullable<ReturnType<typeof parseReleaseVersion>>,
): number {
  const corePairs: ReadonlyArray<readonly [string, string]> = [
    [current.major, latest.major],
    [current.minor, latest.minor],
    [current.patch, latest.patch],
  ]
  for (const [left, right] of corePairs) {
    const leftValue = BigInt(left)
    const rightValue = BigInt(right)
    if (leftValue !== rightValue) return leftValue < rightValue ? -1 : 1
  }
  const leftPre = current.prerelease
  const rightPre = latest.prerelease
  if (leftPre.length === 0 && rightPre.length === 0) return 0
  if (leftPre.length === 0) return 1
  if (rightPre.length === 0) return -1
  const count = Math.min(leftPre.length, rightPre.length)
  for (let index = 0; index < count; index++) {
    const left = leftPre[index]
    const right = rightPre[index]
    if (left === right) continue
    const leftNumeric = /^[0-9]+$/.test(left)
    const rightNumeric = /^[0-9]+$/.test(right)
    if (leftNumeric && rightNumeric) {
      // Preserve IEEE-754 numeric coercion parity for oversized numeric prerelease identifiers.
      const leftNumber = Number(left)
      const rightNumber = Number(right)
      if (leftNumber !== rightNumber) return leftNumber < rightNumber ? -1 : 1
      continue
    }
    if (leftNumeric !== rightNumeric) return leftNumeric ? -1 : 1
    return left < right ? -1 : 1
  }
  if (leftPre.length === rightPre.length) return 0
  return leftPre.length < rightPre.length ? -1 : 1
}

function invalidComponent(value: string) {
  if (value.length > 1 && value.startsWith("0")) return true
  if (value.length !== maximumComponent.length) return value.length > maximumComponent.length
  return value > maximumComponent
}

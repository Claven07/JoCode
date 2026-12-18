import { describe, expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { existsSync } from "node:fs"
import { spawnSync } from "node:child_process"
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { spawn as spawnPty } from "../../core/node_modules/bun-pty"
import {
  CHECKSUM_MANIFEST_NAME,
  createDeterministicZip,
  PORTABLE_ZIP_NAME,
  sha256File,
  validateWindowsArtifactDir,
  WINDOWS_ARTIFACT_FILES,
  ZIP_CHECKSUM_NAME,
} from "../script/windows-dist"
import { verifyArtifact } from "../script/verify-artifact"

const cliDir = path.resolve(import.meta.dirname, "..")
const builtDistDir = path.join(cliDir, "dist", "windows-x64")
const builtExe = path.join(builtDistDir, "jocode.exe")
const releaseDir = path.join(cliDir, "dist", "release")
const builtZip = path.join(releaseDir, PORTABLE_ZIP_NAME)
const builtSums = path.join(releaseDir, CHECKSUM_MANIFEST_NAME)
const installScript = path.join(cliDir, "script", "install.ps1")
const uninstallScript = path.join(cliDir, "script", "uninstall.ps1")

function makeSyntheticPe(machine: number, payload = "synthetic-jocode") {
  const buf = Buffer.alloc(256 + payload.length, 0)
  buf.write("MZ", 0, "ascii")
  buf.writeUInt32LE(0x40, 0x3c)
  buf.writeUInt32LE(0x4550, 0x40)
  buf.writeUInt16LE(machine, 0x44)
  buf.write(payload, 256, "utf8")
  return buf
}

function noBunPath() {
  const sysRoot = process.env.SystemRoot || "C:\\Windows"
  return [path.join(sysRoot, "System32"), sysRoot, path.join(sysRoot, "System32", "WindowsPowerShell", "v1.0")].join(
    path.delimiter,
  )
}

function runPsScript(scriptPath: string, args: string[], env: Record<string, string | undefined>) {
  return spawnSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", scriptPath, ...args], {
    env: { ...process.env, ...env },
    encoding: "utf8",
  })
}

async function createSyntheticSource(dir: string, version = "2.4.4", payload = "synthetic-v1") {
  await mkdir(dir, { recursive: true })
  const repeatedPayload = payload.repeat(64)
  const exe = makeSyntheticPe(0x8664, repeatedPayload)
  await writeFile(path.join(dir, "jocode.exe"), exe)
  await writeFile(path.join(dir, "LICENSE"), "MIT License\r\n")
  await writeFile(path.join(dir, "THIRD_PARTY_NOTICES.txt"), "Notices\r\n")
  await writeFile(path.join(dir, "README.txt"), `JoCode Standalone Windows Distribution\r\nVersion: ${version}\r\n`)
  const exeHash = createHash("sha256").update(exe).digest("hex")
  await writeFile(path.join(dir, "SHA256SUMS"), `${exeHash}  jocode.exe\n`)
  return { exeHash, exe }
}

describe("Windows portable ZIP & user-level installer", () => {
  test("createDeterministicZip creates repeatable verified archive layout", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "jocode-zip-unit-"))
    try {
      const srcDir = path.join(root, "src")
      const { exeHash } = await createSyntheticSource(srcDir)
      const entries = await Promise.all(
        [...WINDOWS_ARTIFACT_FILES].map(async (name) => ({
          name,
          bytes: new Uint8Array(await readFile(path.join(srcDir, name))),
        })),
      )

      const zipA = path.join(root, "out-a", PORTABLE_ZIP_NAME)
      const zipB = path.join(root, "out-b", PORTABLE_ZIP_NAME)
      const statA = await createDeterministicZip({ entries, destPath: zipA })
      await Bun.sleep(25)
      const statB = await createDeterministicZip({ entries, destPath: zipB })

      expect(statA.sha256).toBe(statB.sha256)
      expect(statA.zipBytes).toBe(statB.zipBytes)
      expect(statA.compressionRatio).toBeGreaterThan(0)
      expect(statA.compressionRatio).toBeLessThan(1)

      if (process.platform === "win32") {
        const extractDir = path.join(root, "extracted Spaces & tést")
        await mkdir(extractDir, { recursive: true })
        const tarExe = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "tar.exe")
        const extracted = spawnSync(tarExe, ["-xf", zipA, "-C", extractDir], { encoding: "utf8" })
        expect(extracted.status, extracted.stderr).toBe(0)
        await validateWindowsArtifactDir(extractDir, "x64")
        await verifyArtifact(extractDir)
        expect(await sha256File(path.join(extractDir, "jocode.exe"))).toBe(exeHash)
      }
    } finally {
      await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }).catch(() => {})
    }
  })

  test.skipIf(process.platform !== "win32")(
    "install.ps1 validates checksums, supports spaces/non-ASCII, preserves PATH, is idempotent, and rolls back on failure",
    async () => {
      const root = await mkdtemp(path.join(os.tmpdir(), "jocode-ps-inst-"))
      try {
        const srcV1 = path.join(root, "src-v1")
        const srcV2 = path.join(root, "src-v2")
        const v1 = await createSyntheticSource(srcV1, "2.4.4", "jocode-v1-bytes")
        const v2 = await createSyntheticSource(srcV2, "2.4.5", "jocode-v2-bytes")

        const localAppData = path.join(root, "LocalAppData Spaces & tést")
        const spaceInstall = path.join(root, "Programs With Spaces", "JoCode")
        const nonAsciiInstall = path.join(root, "Programs_tést_प्रोजेक्ट", "JoCode")
        const userPathFile = path.join(root, "user-path.txt")
        const userHome = path.join(root, "home")

        // Pre-seed user PATH and user data/credentials that must never be overwritten.
        const initialPathEntries = ["C:\\Existing Tool\\bin", "C:\\Tools & Scripts"]
        await writeFile(userPathFile, initialPathEntries.join(";"), "utf8")
        await mkdir(path.join(userHome, ".config", "opencode"), { recursive: true })
        await mkdir(path.join(userHome, ".local", "share", "opencode"), { recursive: true })
        const userConfigFile = path.join(userHome, ".config", "opencode", "opencode.json")
        const userDbFile = path.join(userHome, ".local", "share", "opencode", "opencode.db")
        await writeFile(userConfigFile, '{"theme":"custom"}\n')
        await writeFile(userDbFile, "sqlite-session-and-credentials")

        const isoEnv = {
          LOCALAPPDATA: localAppData,
          JOCODE_INSTALL_METADATA_DIR: undefined,
          JOCODE_USER_PATH_FILE: userPathFile,
          HOME: userHome,
          USERPROFILE: userHome,
        }

        // Reject wrong checksum cleanly before touching destination
        const badHash = runPsScript(
          installScript,
          ["-SourceDir", srcV1, "-InstallDir", spaceInstall, "-ExpectedSha256", "0".repeat(64)],
          isoEnv,
        )
        expect(badHash.status).not.toBe(0)
        expect(existsSync(path.join(spaceInstall, "jocode.exe"))).toBe(false)

        // Fresh default install (without -AddToPath) writes under $LOCALAPPDATA\Programs\JoCode
        const defaultRes = runPsScript(installScript, ["-SourceDir", srcV1], isoEnv)
        expect(defaultRes.status, defaultRes.stderr).toBe(0)
        const defaultInstallDir = path.join(localAppData, "Programs", "JoCode")
        expect(existsSync(path.join(defaultInstallDir, "jocode.exe"))).toBe(true)
        const defaultManifest = JSON.parse(await readFile(path.join(localAppData, "JoCode", "install.json"), "utf8"))
        expect(defaultManifest.product).toBe("JoCode")
        expect(defaultManifest.version).toBe("2.4.4")
        expect(defaultManifest.architecture).toBe("x64")
        expect(defaultManifest.installMethod).toBe("powershell-user")
        expect(defaultManifest.addedToPath).toBe(false)
        expect(Object.keys(defaultManifest).toSorted()).toEqual([
          "addedToPath",
          "architecture",
          "exeSha256",
          "installDir",
          "installMethod",
          "installedAt",
          "managedFiles",
          "product",
          "version",
        ])
        // PATH untouched when -AddToPath not requested
        expect(await readFile(userPathFile, "utf8")).toBe(initialPathEntries.join(";"))

        // Clean up default install via uninstall.ps1 (manifest auto-discovery, keep PATH untouched)
        const defaultUninst = runPsScript(uninstallScript, [], isoEnv)
        expect(defaultUninst.status, defaultUninst.stderr).toBe(0)
        expect(existsSync(defaultInstallDir)).toBe(false)
        expect(existsSync(path.join(localAppData, "JoCode"))).toBe(false)
        expect(await readFile(userPathFile, "utf8")).toBe(initialPathEntries.join(";"))

        // Install into spaces path WITH -AddToPath
        const spaceRes = runPsScript(installScript, ["-SourceDir", srcV1, "-InstallDir", spaceInstall, "-AddToPath"], isoEnv)
        expect(spaceRes.status, spaceRes.stderr).toBe(0)
        expect(await readFile(userPathFile, "utf8")).toBe([...initialPathEntries, spaceInstall].join(";"))

        // Repeated installation (upgrade v2 without -AddToPath): idempotent PATH, preserves addedToPath=true
        const repeatRes = runPsScript(installScript, ["-SourceDir", srcV2, "-InstallDir", spaceInstall], isoEnv)
        expect(repeatRes.status, repeatRes.stderr).toBe(0)
        expect(await readFile(userPathFile, "utf8")).toBe([...initialPathEntries, spaceInstall].join(";"))
        expect(await sha256File(path.join(spaceInstall, "jocode.exe"))).toBe(v2.exeHash)
        const updatedManifest = JSON.parse(await readFile(path.join(localAppData, "JoCode", "install.json"), "utf8"))
        expect(updatedManifest.version).toBe("2.4.5")
        expect(updatedManifest.addedToPath).toBe(true)

        // Failed mid-install rollback: lock/protect LICENSE read-only so jocode.exe succeeds first then LICENSE fails;
        // rollback must restore v2 jocode.exe rather than leaving v1 mixed in!
        const licenseDest = path.join(spaceInstall, "LICENSE")
        await chmod(licenseDest, 0o444)
        const failedInstall = runPsScript(installScript, ["-SourceDir", srcV1, "-InstallDir", spaceInstall], isoEnv)
        await chmod(licenseDest, 0o644)
        expect(failedInstall.status).not.toBe(0)
        expect(await sha256File(path.join(spaceInstall, "jocode.exe"))).toBe(v2.exeHash)

        // Uninstall dry run makes zero edits
        const dry = runPsScript(uninstallScript, ["-DryRun"], isoEnv)
        expect(dry.status, dry.stderr).toBe(0)
        expect(dry.stdout).toContain("[DRY RUN]")
        expect(existsSync(path.join(spaceInstall, "jocode.exe"))).toBe(true)
        expect(await readFile(userPathFile, "utf8")).toBe([...initialPathEntries, spaceInstall].join(";"))

        // Unrelated file inside spaceInstall must survive uninstall
        const unrelatedFile = path.join(spaceInstall, "user-note.txt")
        await writeFile(unrelatedFile, "keep-me")
        const fullUninst = runPsScript(uninstallScript, [], isoEnv)
        expect(fullUninst.status, fullUninst.stderr).toBe(0)
        expect(existsSync(path.join(spaceInstall, "jocode.exe"))).toBe(false)
        expect(existsSync(path.join(spaceInstall, "LICENSE"))).toBe(false)
        expect(await readFile(unrelatedFile, "utf8")).toBe("keep-me")
        expect(await readFile(userPathFile, "utf8")).toBe(initialPathEntries.join(";"))

        // Non-ASCII installation, PATH add, uninstall, and user data preservation
        const nonAsciiRes = runPsScript(
          installScript,
          ["-SourceDir", srcV1, "-InstallDir", nonAsciiInstall, "-AddToPath"],
          isoEnv,
        )
        expect(nonAsciiRes.status, nonAsciiRes.stderr).toBe(0)
        expect(await sha256File(path.join(nonAsciiInstall, "jocode.exe"))).toBe(v1.exeHash)
        expect(await readFile(userPathFile, "utf8")).toBe([...initialPathEntries, nonAsciiInstall].join(";"))

        const nonAsciiUninst = runPsScript(uninstallScript, [], isoEnv)
        expect(nonAsciiUninst.status, nonAsciiUninst.stderr).toBe(0)
        expect(existsSync(nonAsciiInstall)).toBe(false)
        expect(await readFile(userPathFile, "utf8")).toBe(initialPathEntries.join(";"))

        // Partially completed / missing files uninstall succeeds cleanly without throwing
        await mkdir(nonAsciiInstall, { recursive: true })
        await writeFile(path.join(nonAsciiInstall, "README.txt"), "partial")
        const partialUninst = runPsScript(uninstallScript, ["-InstallDir", nonAsciiInstall], isoEnv)
        expect(partialUninst.status, partialUninst.stderr).toBe(0)
        expect(existsSync(nonAsciiInstall)).toBe(false)

        // Verify user config & SQLite data remained untouched throughout all install/uninstall steps
        expect(await readFile(userConfigFile, "utf8")).toBe('{"theme":"custom"}\n')
        expect(await readFile(userDbFile, "utf8")).toBe("sqlite-session-and-credentials")
      } finally {
        await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }).catch(() => {})
      }
    },
    30_000,
  )

  test.skipIf(process.platform !== "win32" || !existsSync(builtZip) || !existsSync(builtExe))(
    "built portable ZIP and installed jocode.exe run outside repo without Bun in spaces and non-ASCII dirs",
    async () => {
      await validateWindowsArtifactDir(builtDistDir, "x64")
      expect(existsSync(builtSums)).toBe(true)
      expect(existsSync(path.join(releaseDir, ZIP_CHECKSUM_NAME))).toBe(true)

      const sumsText = await readFile(builtSums, "utf8")
      const actualZipSha = await sha256File(builtZip)
      const actualExeSha = await sha256File(builtExe)
      expect(sumsText).toContain(`${actualZipSha}  ${PORTABLE_ZIP_NAME}`)
      expect(sumsText).toContain(`${actualExeSha}  jocode.exe`)

      const root = await mkdtemp(path.join(os.tmpdir(), "jocode-e2e-dist-"))
      try {
        const extractDir = path.join(root, "Extracted Archive & tést")
        const installDir = path.join(root, "User Install Spaces & tést", "JoCode")
        const projectDir = path.join(root, "External Git Project Spaces & tést")
        const localAppData = path.join(root, "localappdata")
        const homeDir = path.join(root, "home")
        const userPathFile = path.join(root, "user-path.txt")

        await mkdir(extractDir, { recursive: true })
        await mkdir(path.join(projectDir, "src"), { recursive: true })
        await mkdir(path.join(homeDir, "data", "opencode"), { recursive: true })
        await mkdir(path.join(homeDir, "config", "opencode"), { recursive: true })
        await mkdir(path.join(homeDir, "state", "opencode"), { recursive: true })
        await writeFile(path.join(projectDir, "src", "app.ts"), "export const ok = true\n")
        await writeFile(path.join(homeDir, "config", "opencode", "opencode.json"), '{"keep":true}\n')
        await writeFile(path.join(homeDir, "data", "opencode", "opencode.db"), "existing-user-db")
        await writeFile(userPathFile, "C:\\Existing\\Tool", "utf8")

        const bsdtar = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "tar.exe")
        const zipList = spawnSync(bsdtar, ["-tf", builtZip], { encoding: "utf8" })
        expect(zipList.status, zipList.stderr).toBe(0)
        expect(zipList.stdout.trim().split(/\r?\n/).map((line) => line.trim()).toSorted()).toEqual(
          [...WINDOWS_ARTIFACT_FILES].toSorted(),
        )
        const extracted = spawnSync(bsdtar, ["-xf", builtZip, "-C", extractDir], { encoding: "utf8" })
        expect(extracted.status, extracted.stderr).toBe(0)
        await validateWindowsArtifactDir(extractDir, "x64")

        const psEnv = {
          LOCALAPPDATA: localAppData,
          JOCODE_INSTALL_METADATA_DIR: undefined,
          JOCODE_USER_PATH_FILE: userPathFile,
        }
        const installed = runPsScript(
          installScript,
          ["-SourceDir", extractDir, "-InstallDir", installDir, "-ChecksumFile", builtSums, "-AddToPath"],
          psEnv,
        )
        expect(installed.status, installed.stderr).toBe(0)
        expect(await readFile(userPathFile, "utf8")).toBe(`C:\\Existing\\Tool;${installDir}`)

        const installedExe = path.join(installDir, "jocode.exe")
        const cleanEnv: Record<string, string> = {
          PATH: noBunPath(),
          SystemRoot: process.env.SystemRoot || "C:\\Windows",
          SystemDrive: process.env.SystemDrive || "C:",
          COMSPEC: process.env.COMSPEC || "C:\\Windows\\System32\\cmd.exe",
          PATHEXT: process.env.PATHEXT || ".COM;.EXE;.BAT;.CMD",
          HOME: homeDir,
          USERPROFILE: homeDir,
          LOCALAPPDATA: localAppData,
          APPDATA: path.join(homeDir, "AppData", "Roaming"),
          TEMP: path.join(root, "tmp"),
          TMP: path.join(root, "tmp"),
          XDG_DATA_HOME: path.join(homeDir, "data"),
          XDG_CONFIG_HOME: path.join(homeDir, "config"),
          XDG_STATE_HOME: path.join(homeDir, "state"),
          XDG_CACHE_HOME: path.join(homeDir, "cache"),
          OPENCODE_DB: path.join(root, "runtime", "opencode.db"),
          OPENCODE_DISABLE_AUTOUPDATE: "1",
          OPENCODE_DISABLE_MODELS_FETCH: "1",
        }
        await mkdir(cleanEnv.TEMP, { recursive: true })
        await mkdir(path.dirname(cleanEnv.OPENCODE_DB), { recursive: true })

        // Launch installed jocode --version from unrelated project directory with no Bun on PATH
        const verRes = spawnSync(installedExe, ["--version"], {
          cwd: projectDir,
          env: cleanEnv,
          encoding: "utf8",
        })
        expect(verRes.status, verRes.stderr).toBe(0)
        expect(verRes.stdout.trim()).toMatch(/^jocode\s+v\d+\.\d+\.\d+/)

        // Launch installed jocode uninstall --dry-run to verify user-installer detection
        const cliUninstallDry = spawnSync(installedExe, ["uninstall", "--dry-run"], {
          cwd: projectDir,
          env: cleanEnv,
          encoding: "utf8",
        })
        expect(cliUninstallDry.status, cliUninstallDry.stderr).toBe(0)
        expect(cliUninstallDry.stdout).toContain("Installation method: user-level Windows installer")
        expect(cliUninstallDry.stdout).toContain("uninstall.ps1")
        expect(cliUninstallDry.stdout).not.toContain("rm '")

        // Launch interactive TUI from unrelated project dir inside real ConPTY without Bun on PATH
        let frames = ""
        const pty = spawnPty(installedExe, ["--standalone"], {
          name: "xterm-256color",
          cols: 120,
          rows: 34,
          cwd: projectDir,
          env: cleanEnv,
        })
        pty.onData((chunk) => {
          frames += chunk
        })
        const exitPromise = new Promise<{ exitCode: number }>((resolve) => {
          pty.onExit((ev) => resolve(ev))
        })

        let rendered = false
        for (let i = 0; i < 60; i++) {
          await Bun.sleep(250)
          const plain = frames
            .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, "")
            .replace(/\x1b\[[0-9;?<>]*[ -/]*[@-~]/g, " ")
            .replace(/\x1b[@-Z\\-_]/g, "")
            .replace(/[\x00-\x08\x0b-\x1f\x7f]/g, " ")
            .replace(/\s+/g, " ")
            .trim()
          if (plain.includes("JoCode") || plain.includes("ctrl+p") || plain.includes("Ask anything")) {
            rendered = true
            await Bun.sleep(500)
            break
          }
        }
        expect(rendered).toBe(true)

        pty.write("\x03")
        await Bun.sleep(300)
        pty.write("\x03")
        const exited = await Promise.race([
          exitPromise,
          Bun.sleep(4000).then(() => {
            pty.kill()
            return { exitCode: -1 }
          }),
        ])
        expect(exited.exitCode).toBe(130)

        // Uninstall via uninstall.ps1 cleanly removes installed files & PATH, keeping user data intact
        const cleaned = runPsScript(uninstallScript, [], psEnv)
        expect(cleaned.status, cleaned.stderr).toBe(0)
        expect(existsSync(installDir)).toBe(false)
        expect(await readFile(userPathFile, "utf8")).toBe("C:\\Existing\\Tool")
        expect(await readFile(path.join(homeDir, "config", "opencode", "opencode.json"), "utf8")).toBe('{"keep":true}\n')
        expect(await readFile(path.join(homeDir, "data", "opencode", "opencode.db"), "utf8")).toBe("existing-user-db")
      } finally {
        await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }).catch(() => {})
      }
    },
    60_000,
  )
})

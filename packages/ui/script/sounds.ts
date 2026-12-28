// Synthesizes the notification sounds in src/assets/audio from oscillators and seeded noise, so they are original
// works under this repository's license. Run `bun script/sounds.ts`; it needs ffmpeg with the libmp3lame encoder.
import { $ } from "bun"
import { mkdtemp, rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"

const rate = 44_100

const peak = 10 ** (-10 / 20)

type Voice = {
  at: number
  length: number
  from: number
  // The pitch glides here over the voice's length.
  to?: number
  wave: "sine" | "triangle" | "square" | "noise"
  gain?: number
  // Amplitudes of the harmonics, the fundamental first.
  partials?: readonly number[]
}

// Pitches are semitones from A4.
const hz = (semitone: number) => 440 * 2 ** (semitone / 12)

const bell = (at: number, semitone: number, length: number): Voice => ({
  at,
  length,
  from: hz(semitone),
  wave: "sine",
  partials: [1, 0.35, 0.12],
})

const alert = [3, 5, 7, 8, 10, 12, 0, -2, 2, 14].map((root, index) => {
  const length = 0.45 + 0.15 * (index % 3)

  return [
    bell(0, root, length),
    bell(0.12, root + [7, 4, 5, 7, 12, 4, 7, 5, 9, 3][index]!, length),
    ...(index % 3 === 2 ? [bell(0.24, root + 12, length)] : []),
  ]
})

const bipBop = [19, 17, 15, 22, 14, 12, 20, 24, 10, 16].map((high, index) =>
  Array.from({ length: index >= 6 ? 4 : 2 }, (_, blip): Voice => ({
    at: blip * (0.09 + 0.01 * (index % 4)),
    length: 0.09 + 0.02 * (index % 2),
    from: hz(blip % 2 === 0 ? high : high - [7, 5, 12, 4, 7, 5, 3, 12, 7, 2][index]!),
    wave: index % 2 === 0 ? "triangle" : "square",
  })),
)

const nope = [-2, -4, -6, -1, -8, -3, -5, -9, -7, -11, 0, -10].map((start, index): Voice[] => {
  const end = start - [3, 6, 1, 5, 4, 7, 2, 3, 6, 5, 8, 4][index]!

  if (index % 2 === 1)
    return [{ at: 0, length: 0.3 + 0.02 * index, from: hz(start), to: hz(end), wave: "triangle", partials: [1, 0.5] }]

  return [
    { at: 0, length: 0.16, from: hz(start), wave: "triangle", partials: [1, 0.5] },
    { at: 0.13 + 0.005 * index, length: 0.24, from: hz(end), wave: "triangle", partials: [1, 0.5] },
  ]
})

const staplebops = [-19, -17, -15, -22, -12, -14, -24].map((pitch, index) =>
  Array.from({ length: 2 + (index % 3) }, (_, hit) => hit * (0.11 + 0.01 * index)).flatMap((at, hit): Voice[] => [
    { at, length: 0.03, from: 0, wave: "noise", gain: 0.45 },
    { at, length: 0.14, from: hz(pitch + 19 + hit), to: hz(pitch + hit), wave: "sine" },
  ]),
)

const yup = [3, 5, 7, 10, 12, 15].map((root, index) =>
  (index % 2 === 0 ? [0, 7, 12] : [0, 4, 7, 12]).map(
    (step, position): Voice => ({
      at: position * 0.07,
      length: 0.28 + 0.02 * index,
      from: hz(root + step),
      wave: "triangle",
      partials: [1, 0.2],
    }),
  ),
)

const families = { alert, "bip-bop": bipBop, nope, staplebops, yup }

const output = path.join(import.meta.dir, "../src/assets/audio")

const temporary = await mkdtemp(path.join(os.tmpdir(), "jocode-sounds-"))

for (const [family, sounds] of Object.entries(families)) {
  for (const [index, voices] of sounds.entries()) {
    const name = `${family}-${String(index + 1).padStart(2, "0")}`
    const source = path.join(temporary, `${name}.wav`)
    await Bun.write(source, wav(synthesize(voices, seeded(index + 1))))
    // Bit-exact output keeps encoder version tags out, so a rerun with the same ffmpeg reproduces the files.
    const input = ["-hide_banner", "-loglevel", "error", "-y", "-i", source, "-map_metadata", "-1"]
    const exact = ["-fflags", "+bitexact", "-flags:a", "+bitexact"]
    await $`ffmpeg ${input} ${exact} -c:a libmp3lame -b:a 96k ${path.join(output, `${name}.mp3`)}`
    await $`ffmpeg ${input} ${exact} -c:a aac -b:a 64k ${path.join(output, `${name}.aac`)}`
  }
}

await rm(temporary, { recursive: true, force: true })

function synthesize(voices: readonly Voice[], random: () => number) {
  const samples = new Float64Array(Math.ceil(Math.max(...voices.map((voice) => voice.at + voice.length)) * rate))

  for (const voice of voices) {
    const start = Math.round(voice.at * rate)
    const length = Math.min(Math.round(voice.length * rate), samples.length - start)
    let phase = 0

    for (let n = 0; n < length; n++) {
      const progress = n / length
      phase += (voice.from * ((voice.to ?? voice.from) / (voice.from || 1)) ** progress) / rate
      // A short attack and release avoid clicks; the decay between them shapes the note.
      const envelope = Math.min(1, n / (0.004 * rate), (length - n) / (0.006 * rate)) * Math.exp(-5 * progress)
      samples[start + n]! += (voice.gain ?? 1) * envelope * oscillate(voice, phase, random)
    }
  }

  const loudest = samples.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0)

  return Int16Array.from(samples, (sample) => Math.round((sample / loudest) * peak * 32_767))
}

function oscillate(voice: Voice, phase: number, random: () => number) {
  if (voice.wave === "noise") return random() * 2 - 1

  return (voice.partials ?? [1]).reduce((sum, amplitude, index) => {
    const cycle = (phase * (index + 1)) % 1

    if (voice.wave === "sine") return sum + amplitude * Math.sin(2 * Math.PI * cycle)

    if (voice.wave === "triangle") return sum + amplitude * (1 - 4 * Math.abs(cycle - 0.5))

    return sum + amplitude * (cycle < 0.5 ? 0.6 : -0.6)
  }, 0)
}

// mulberry32, so the noise bursts are the same on every run.
function seeded(seed: number) {
  let state = seed >>> 0

  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    const first = Math.imul(state ^ (state >>> 15), state | 1)
    const second = first ^ (first + Math.imul(first ^ (first >>> 7), first | 61))

    return ((second ^ (second >>> 14)) >>> 0) / 4_294_967_296
  }
}

function wav(samples: Int16Array) {
  const header = Buffer.alloc(44)
  header.write("RIFF", 0)
  header.writeUInt32LE(36 + samples.byteLength, 4)
  header.write("WAVEfmt ", 8)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(1, 22)
  header.writeUInt32LE(rate, 24)
  header.writeUInt32LE(rate * 2, 28)
  header.writeUInt16LE(2, 32)
  header.writeUInt16LE(16, 34)
  header.write("data", 36)
  header.writeUInt32LE(samples.byteLength, 40)

  return Buffer.concat([header, Buffer.from(samples.buffer)])
}

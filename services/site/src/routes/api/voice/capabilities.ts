import { voiceMode } from "~/component/site/voice/flag"

// Which parts of the voice assistant run on a server key here: ElevenLabs speech and transcription
// with ELEVENLABS_API_KEY, model answers with JoCode's configured endpoint and key.
export function GET() {
  // Voice mode is off for launch (voice/flag.ts): no route, no model or speech calls.
  if (!voiceMode) return new Response("Not found", { status: 404 })
  return Response.json({
    speech: Boolean(process.env.ELEVENLABS_API_KEY),
    transcribe: Boolean(process.env.ELEVENLABS_API_KEY),
    model: Boolean(process.env.JOCODE_API_KEY && process.env.JOCODE_VOICE_API_URL),
  })
}

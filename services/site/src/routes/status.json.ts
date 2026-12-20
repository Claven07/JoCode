// JoCode does not have a separate status service yet.
export async function GET() {
  return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } })
}

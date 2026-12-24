// Turns one sentence into Mo's voice, for signed-in people. The voice itself is made by the server in voice-server/.
// Its address and key stay here: `npx supabase secrets set VOICE_URL=https://... VOICE_KEY=...`
import "@supabase/functions-js/edge-runtime.d.ts"
import { withSupabase } from "@supabase/server"

const VOICES = ["sunny", "hype", "calm", "coach", "playful"]
/** Longer than any sentence Mo says in one go. */
const LONGEST_TEXT = 600
/** Someone who waits longer than this hears the phone's own voice instead. */
const TIMEOUT = 12_000

const fail = (error: string, status: number) => Response.json({ error }, { status })

export default {
  fetch: withSupabase({ auth: "user" }, async (req, ctx) => {
    const url = Deno.env.get("VOICE_URL")?.replace(/\/+$/, ""), key = Deno.env.get("VOICE_KEY")
    if (!url || !key) return fail("not_set_up", 503)
    const body = await req.json().catch(() => null)
    if (body?.check === true) {
      // Also wakes a voice server that was asleep, before the first sentence needs it.
      const health = await fetch(`${url}/health`, { signal: AbortSignal.timeout(TIMEOUT) }).catch(() => null)
      await health?.body?.cancel()
      return health?.ok ? Response.json({ ready: true }) : fail("failed", 502)
    }

    const text = typeof body?.text === "string" ? body.text.trim() : ""
    if (!text || text.length > LONGEST_TEXT || !VOICES.includes(body.voice)) return fail("bad_request", 400)

    // Counted before the voice is made, so a loop can't keep the server busy.
    const { data: allowed, error } = await ctx.supabase.rpc("speech_allowed", { letters: text.length })
    if (error) return fail("failed", 500)
    if (!allowed) return fail("limit", 429)

    try {
      const made = await fetch(`${url}/speak`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
        body: JSON.stringify({ text, voice: body.voice, language: "en" }),
        signal: AbortSignal.timeout(TIMEOUT),
      })
      if (!made.ok) {
        console.error("Voice server refused", made.status)
        await made.body?.cancel()
        return fail(made.status === 503 ? "busy" : "failed", made.status === 503 ? 503 : 502)
      }
      return new Response(made.body, { headers: { "content-type": "application/json", "cache-control": "no-store" } })
    } catch (e) {
      // Only the kind of error is logged. Never the text.
      console.error("Voice server failed", e instanceof Error ? e.name : "unknown")
      return fail("failed", 502)
    }
  }),
}

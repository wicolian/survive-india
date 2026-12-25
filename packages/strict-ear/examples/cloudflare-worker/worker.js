// Your own ear endpoint: POST /v1/ear (multipart: audio, text, lang) gives the report. The Sarvam key stays here.
//
//   npx wrangler dev                          (the key: SARVAM_API_KEY=... in a file named .dev.vars)
//   npx wrangler secret put SARVAM_API_KEY    then: npx wrangler deploy
//
// Before you open it to the world, put a limit on it: each call costs you money.
import { check, EarError } from "strict-ear";

const STATUS = { audio: 400, input: 400, busy: 503 };
const cors = { "access-control-allow-origin": "*" };

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { headers: { ...cors, "access-control-allow-methods": "POST" } });
    if (request.method !== "POST" || new URL(request.url).pathname !== "/v1/ear") return new Response("POST /v1/ear", { status: 404 });
    try {
      const form = await request.formData();
      const missing = ["audio", "text", "lang"].filter((name) => !form.get(name));
      if (missing.length) throw new EarError("input", `the form needs ${missing.join(", ")}. For example: curl URL -F audio=@clip.wav -F lang=kn-IN -F text="the line"`);
      const report = await check({
        meant: form.get("text"),
        lang: form.get("lang"),
        audio: form.get("audio"),
        apiKey: env.SARVAM_API_KEY,
        sarvamUrl: env.SARVAM_URL,
      });
      return Response.json(report, { headers: cors });
    } catch (e) {
      const known = e instanceof EarError && e.code in STATUS;
      if (!known) console.error(e);
      const body = { error: known ? e.code : "server", message: known ? e.message : "The ear had a fault. Try again." };
      return Response.json(body, { status: known ? STATUS[e.code] : 500, headers: cors });
    }
  },
};

// Generates a battle-map floor texture, or a sheet of props, with Gemini.
//
//   - The prompt is assembled server-side from the description and an optional
//     environment and condition (see lib/mapprompt.js), so the clauses that make
//     the image usable as a floor are enforced here rather than left to whoever
//     is typing.
//   - There is NO sign-in on this endpoint. It spends the owner's key on every
//     call, so deploy it where only people you trust can reach it (a private
//     Vercel project, deployment protection, or a network allowlist), or put
//     your own check at the top of the handler.
//   - Returns the image bytes rather than base64 JSON; base64 inflates it by a
//     third for no benefit and the browser re-encodes it anyway. The caller
//     shrinks it client-side.

import { buildTexturePrompt, buildSpritesPrompt } from "../lib/mapprompt.js";
import {
  buildSketchReadPrompt, readReading, READING_SCHEMA, READ_IMAGE_TYPES, MAX_READ_IMAGE_CHARS
} from "../lib/sketchprompt.js";

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const MODEL = "gemini-3.1-flash-image";
// Reading a picture of a map is looking, not drawing: a model that answers in
// words (JSON), and sees well enough to place a room on a photographed page.
// Thinking kept low: on a test sketch it read the same as thinking hard, and
// far faster. (The model the Rogue Trader builder reads sketches with.)
const READ_MODEL = "gemini-3.8-flash";

async function callGeminiImage(prompt, apiKey) {
  const res = await fetch(`${GEMINI_BASE}/${MODEL}:generateContent?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseModalities: ["IMAGE"] }
    })
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Gemini ${res.status}: ${text.slice(0, 300)}`);
  }

  const data = await res.json();
  const part = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData);
  if (!part) throw new Error("Gemini returned no image data");
  return {
    buf: Buffer.from(part.inlineData.data, "base64"),
    mime: part.inlineData.mimeType || "image/png"
  };
}

/* A picture of a map read into a plan (lib/sketchprompt.js): the words, then
   the picture, and the answer asked for as JSON in the plan's shape. */
async function callGeminiRead(prompt, apiKey, image, mime) {
  const res = await fetch(`${GEMINI_BASE}/${READ_MODEL}:generateContent?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }, { inlineData: { mimeType: mime, data: image } }] }],
      generationConfig: {
        responseMimeType: "application/json", responseSchema: READING_SCHEMA, thinkingConfig: { thinkingLevel: "low" }
      }
    })
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Gemini ${res.status}: ${text.slice(0, 300)}`);
  }
  const data = await res.json();
  const text = (data.candidates?.[0]?.content?.parts || []).filter((p) => p.text && !p.thought).map((p) => p.text).join("");
  if (!text) throw new Error("Gemini returned no reading");
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("The picture could not be read into a plan");
  }
}

const readableImage = (body) => typeof body.image === "string" && body.image.length > 0
  && body.image.length <= MAX_READ_IMAGE_CHARS && /^[A-Za-z0-9+/=]+$/.test(body.image)
  && READ_IMAGE_TYPES.includes(body.mime);

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).end();
  }
  res.setHeader("Cache-Control", "no-store");

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    return res.status(503).json({ error: "GEMINI_API_KEY is not configured on this deployment" });
  }

  try {
    /* Two things this endpoint makes, from the same description: the floor,
       and the sixteen props that stand on it. One endpoint rather than two
       because the shape of the call is identical and only the wrapper around
       the description differs. */
    const body = req.body || {};
    /* And a third that makes nothing: a picture of a map, read into a sketch
       plan for the battle map's Sketch tool, answered in JSON. A picture that
       is not one is refused before the key is spent. */
    if (body.kind === "read_sketch") {
      if (!readableImage(body)) {
        return res.status(400).json({ error: "Send the picture as a JPEG, PNG or WebP of no more than about 3 MB." });
      }
      const raw = await callGeminiRead(buildSketchReadPrompt(body), apiKey.trim(), body.image, body.mime);
      return res.status(200).json({ reading: readReading(raw) });
    }
    const prompt = body.kind === "sprites"
      ? buildSpritesPrompt(body)
      : buildTexturePrompt(body);
    const { buf, mime } = await callGeminiImage(prompt, apiKey.trim());
    res.setHeader("Content-Type", mime);
    res.setHeader("X-Prompt", encodeURIComponent(prompt.slice(0, 900)));
    return res.status(200).send(buf);
  } catch (err) {
    console.error("[generate-texture]", err && err.message);
    return res.status(502).json({ error: err.message || "generation_failed" });
  }
}

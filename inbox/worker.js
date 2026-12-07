// stagemix-inbox: the StageMix app's alignment uploads (its own alignments, kv's manual offsets) into R2, merged into
// x/ by the nightly alignment (stagemix-ios tools/snapshot/ci-align.sh). One route: POST /x, header x-stagemix-key.
// Secrets: INBOX_KEY (the app's key), PREFIX (where the snapshot lives in the bucket). Nothing else is read or served.
import { validate } from "./validate.js";

const MAX_BYTES = 4096;
const json = (status, error) =>
  new Response(error ? JSON.stringify({ error }) : null, {
    status,
    headers: error ? { "content-type": "application/json" } : {},
  });

async function sameKey(given, expected) {
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(given)),
    crypto.subtle.digest("SHA-256", enc.encode(expected)),
  ]);
  return crypto.subtle.timingSafeEqual(a, b);
}

// yyyymmddHHMMss (UTC), then the milliseconds first in the random part: the nightly run merges in name order.
function stamp(d) {
  return d.toISOString().replace(/[-:T]/g, "").slice(0, 14) + "-" + String(d.getUTCMilliseconds()).padStart(3, "0");
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/x") return json(404, "not found");
    if (request.method !== "POST") return json(405, "method");
    const ip = request.headers.get("cf-connecting-ip") || "none";
    const { success } = await env.LIMIT.limit({ key: ip });
    if (!success) return json(429, "slow down");
    if (!env.INBOX_KEY || !env.PREFIX) return json(503, "not configured");
    if (!(await sameKey(request.headers.get("x-stagemix-key") || "", env.INBOX_KEY))) return json(401, "key");

    const declared = Number(request.headers.get("content-length") || "0");
    if (declared > MAX_BYTES) return json(413, "too large");
    // Read at most MAX_BYTES + 1 whatever the header says.
    const reader = request.body?.getReader();
    const chunks = [];
    let size = 0;
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_BYTES) { await reader.cancel(); return json(413, "too large"); }
        chunks.push(value);
      }
    }
    const bytes = new Uint8Array(size);
    let at = 0;
    for (const c of chunks) { bytes.set(c, at); at += c.byteLength; }
    let body;
    try { body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); } catch { return json(400, "json"); }
    const upload = validate(body);
    if (!upload) return json(400, "invalid");

    const rand = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");
    const key = `${env.PREFIX}/ci-keep/align/inbox/${stamp(new Date())}${rand}.json`;
    await env.DATA.put(key, JSON.stringify(upload), { httpMetadata: { contentType: "application/json" } });
    console.log(JSON.stringify({ message: "upload", src: upload.src }));
    return json(204);
  },
};

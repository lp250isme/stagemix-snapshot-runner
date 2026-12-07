// The upload's checks (the same rules as StageCore AlignPlan.Upload, which checks the stored file again). Returns the
// normalized upload (fields in a fixed order, pair rebuilt) or null.
const ID = /^[A-Za-z0-9_-]{11}$/;
const PAGE = /^[ap]\/[^/\u0000-\u001f]{1,120}$/;
const KEYS = new Set(["v", "page", "ref", "other", "src", "a", "k", "pair", "s"]);
const SRC = new Set(["auto", "manual", "reset"]);
const MAX_SEC = 3600, MAX_ANCHORS = 64;

const sec = (x) => typeof x === "number" && Number.isFinite(x) && Math.abs(x) <= MAX_SEC;
const unit = (x) => typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= 1;
const version = (x) => Number.isInteger(x) && x >= 0 && x <= 1_000_000;

// SyncFile.Pair as in x/: [offset, conf] or [[[ref, other], …], conf] or [[…], conf, 1].
export function pair(p) {
  if (!Array.isArray(p)) return null;
  if (p.length === 2 && sec(p[0]) && unit(p[1])) return [p[0], p[1]];
  if (p.length < 2 || p.length > 3 || !Array.isArray(p[0]) || !unit(p[1])) return null;
  if (p.length === 3 && p[2] !== 1) return null;
  const a = p[0];
  if (a.length < 1 || a.length > MAX_ANCHORS) return null;
  if (!a.every((x) => Array.isArray(x) && x.length === 2 && sec(x[0]) && sec(x[1]))) return null;
  const out = [a.map((x) => [x[0], x[1]]), p[1]];
  if (p.length === 3) out.push(1);
  return out;
}

export function validate(b) {
  if (!b || typeof b !== "object" || Array.isArray(b)) return null;
  if (Object.keys(b).some((k) => !KEYS.has(k))) return null;
  if (b.v !== 1 || typeof b.page !== "string" || !PAGE.test(b.page) || b.page.includes("..")) return null;
  if (typeof b.ref !== "string" || !ID.test(b.ref) || typeof b.other !== "string" || !ID.test(b.other)) return null;
  if (b.ref === b.other || !SRC.has(b.src) || !version(b.a) || !version(b.k)) return null;
  if (b.s !== undefined && !unit(b.s)) return null;
  const out = { v: 1, page: b.page, ref: b.ref, other: b.other, src: b.src, a: b.a, k: b.k };
  if (b.src === "reset") {
    if (b.pair !== undefined) return null;
  } else {
    const p = pair(b.pair);
    if (!p) return null;
    out.pair = p;
  }
  if (b.s !== undefined) out.s = b.s;
  return out;
}

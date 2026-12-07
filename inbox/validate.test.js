import { test } from "node:test";
import assert from "node:assert/strict";
import { validate } from "./validate.js";
import worker from "./worker.js";

const good = { v: 1, page: "a/ILLIT", ref: "WxPXMat4d_k", other: "AR1233iqQmw", src: "manual", a: 5, k: 1, pair: [-0.476, 0.93], s: 0.8 };
const w = (o) => ({ ...good, ...o });

test("accepts the three kinds, normalized", () => {
  assert.deepEqual(validate({ s: 0.8, pair: [-0.476, 0.93], ...good }), good);
  const steps = w({ src: "auto", page: "p/X Y", pair: [[[0, 1.2], [61.5, 4.7]], 0.81, 1], s: undefined });
  delete steps.s;
  assert.deepEqual(validate(steps).pair, [[[0, 1.2], [61.5, 4.7]], 0.81, 1]);
  const reset = w({ src: "reset" });
  delete reset.pair;
  assert.deepEqual(validate(reset), { v: 1, page: "a/ILLIT", ref: "WxPXMat4d_k", other: "AR1233iqQmw", src: "reset", a: 5, k: 1, s: 0.8 });
  assert.equal(JSON.stringify(validate(good)), JSON.stringify(good));
});

test("rejects", () => {
  const anchors = Array.from({ length: 65 }, (_, i) => [i, i]);
  const bad = [
    null, [], "x", w({ extra: 1 }), w({ v: 2 }), w({ ref: "short" }), w({ other: "WxPXMat4d_k" }), w({ ref: "WxPXMat4d_k!" }),
    w({ page: "a/../x" }), w({ page: "v/X" }), w({ page: "a/X/Y" }), w({ page: "a/" }), w({ page: "a/" + "x".repeat(121) }),
    w({ page: "a/x\ny" }), w({ src: "other" }), w({ src: "reset" }), w({ pair: undefined }), w({ a: 1.5 }), w({ k: -1 }),
    w({ a: "5" }), w({ s: 1.2 }), w({ s: "0.5" }), w({ pair: [3601, 0.9] }), w({ pair: [1, 1.1] }), w({ pair: [1] }),
    w({ pair: [[], 0.9] }), w({ pair: [anchors, 0.9] }), w({ pair: [[[0, 1, 2]], 0.9] }), w({ pair: [[[0, 1]], 0.9, 2] }),
    w({ pair: [[[0, -4000]], 0.9] }), w({ pair: [null, 0.9] }), w({ pair: [1, 0.9, 1] }),
  ];
  for (const b of bad) assert.equal(validate(b), null, JSON.stringify(b));
});

test("worker: key, size, validation, R2 write", async () => {
  crypto.subtle.timingSafeEqual ??= (a, b) => Buffer.from(a).equals(Buffer.from(b));
  const puts = [];
  const env = {
    INBOX_KEY: "k3y", PREFIX: "pfx",
    LIMIT: { limit: async () => ({ success: true }) },
    DATA: { put: async (k, v) => puts.push([k, v]) },
  };
  const req = (body, key = "k3y", path = "/x", method = "POST") =>
    new Request("https://stagemix-inbox.kvcc.me" + path, { method, headers: { "x-stagemix-key": key }, body });
  assert.equal((await worker.fetch(req(JSON.stringify(good), "nope"), env)).status, 401);
  assert.equal((await worker.fetch(req(null, "k3y", "/x", "GET"), env)).status, 405);
  assert.equal((await worker.fetch(req(null, "k3y", "/y", "GET"), env)).status, 404);
  assert.equal((await worker.fetch(req("x".repeat(5000)), env)).status, 413);
  assert.equal((await worker.fetch(req("{"), env)).status, 400);
  assert.equal((await worker.fetch(req(JSON.stringify(w({ v: 2 }))), env)).status, 400);
  assert.equal(puts.length, 0);
  assert.equal((await worker.fetch(req(JSON.stringify(w({ s: undefined }))), env)).status, 204);
  assert.equal(puts.length, 1);
  assert.match(puts[0][0], /^pfx\/ci-keep\/align\/inbox\/\d{14}-\d{3}[0-9a-f]{16}\.json$/);
  const { s, ...noS } = good;
  assert.deepEqual(JSON.parse(puts[0][1]), noS);
  assert.equal((await worker.fetch(req(JSON.stringify(good)), { ...env, LIMIT: { limit: async () => ({ success: false }) } })).status, 429);
});

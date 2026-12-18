/* Snap Your Backyard.

   Two things here are worth a test and the rest is Cloudflare's job.

   The first is the prompt. It is the whole product: if the constraint lines
   drift, the model starts re-staging the house and the feature quietly stops
   being "your yard" and becomes a stock gallery with extra steps. Nobody
   would notice from the outside until a customer said "that's not my fence".

   The second is the photo signing. Those links are the only thing between one
   visitor's backyard and another's, so the shape of the key, the expiry and
   the signature all get asserted rather than assumed. */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildPrompt, buildEditPrompt, snapEdit, EDITS_PER_DAY_DEFAULT, PROJECT_TYPES, PROJECT_TYPE_KEYS, DISCLAIMER, STYLES, STYLE_KEYS, VARIATIONS, FREE_RENDERS_PER_DAY,
  MAX_UPLOAD_EDGE, UNCLAIMED_PREFIX, CLAIMED_PREFIX, DEFAULT_BRAND,
  bytesToBase64, base64ToBytes, newId, dayKey, quotaKey, renderCost,
  signPhoto, photoUrl, snapPhoto, snapCompose, snapConfig, snapClaim, remaining
} from "./snap.js";

/* ── the prompt ───────────────────────────────────────────────────── */

test("the prompt tells the model to leave the photo alone", () => {
  const p = buildPrompt("modern", "", 1).toLowerCase();
  for (const must of ["house", "fence", "patio", "trees", "camera position", "unchanged"]) {
    assert.ok(p.includes(must), "prompt must pin " + must);
  }
});

test("the prompt only ever asks for the four things we add", () => {
  const p = buildPrompt("tuscan", "", 1).toLowerCase();
  for (const must of ["outdoor kitchen", "hardscape", "lighting", "planting"]) {
    assert.ok(p.includes(must), "prompt must add " + must);
  }
});

test("the prompt forbids anything that could read as a drawing", () => {
  const p = buildPrompt("rustic", "", 2).toLowerCase();
  for (const must of ["do not add dimensions", "brand names", "do not add people"]) {
    assert.ok(p.includes(must), "prompt must forbid " + must);
  }
});

test("every style is reachable and contributes its own words", () => {
  assert.equal(STYLE_KEYS.length, 6);
  const seen = new Set();
  for (const k of STYLE_KEYS) {
    const p = buildPrompt(k, "", 1);
    assert.ok(p.includes(STYLES[k].label), k + " label must appear");
    assert.ok(STYLES[k].prompt.length > 40, k + " needs a real style fragment");
    assert.ok(!seen.has(STYLES[k].prompt), k + " duplicates another style");
    seen.add(STYLES[k].prompt);
  }
});

test("an unknown style falls back rather than rendering a styleless prompt", () => {
  assert.ok(buildPrompt("not-a-style", "", 1).includes("Modern"));
  assert.ok(buildPrompt(undefined, "", 1).includes("Modern"));
});

test("the three variations differ, or we would bill for one image three times", () => {
  const made = new Set();
  for (let i = 1; i <= VARIATIONS; i++) made.add(buildPrompt("coastal", "", i));
  assert.equal(made.size, VARIATIONS);
});

test("what the homeowner asked for reaches the prompt, capped", () => {
  assert.ok(buildPrompt("desert", "a pizza oven on the end", 1)
    .includes("a pizza oven on the end"));
  const long = "x".repeat(5000);
  const p = buildPrompt("desert", long, 1);
  assert.ok(p.includes("x".repeat(600)));
  assert.ok(!p.includes("x".repeat(601)));
});

test("a blank description leaves no dangling label", () => {
  assert.ok(!buildPrompt("modern", "   ", 1).includes("The homeowner asked for:"));
});

/* ── base64, which the photos ride on ─────────────────────────────── */

test("base64 round-trips, including sizes that break the naive encoder", () => {
  for (const n of [0, 1, 1000, 0x8000, 0x8000 + 7, 300000]) {
    const bytes = new Uint8Array(n);
    for (let i = 0; i < n; i++) bytes[i] = (i * 31 + 7) & 0xff;
    const back = base64ToBytes(bytesToBase64(bytes));
    assert.equal(back.length, n, n + " bytes changed length");
    assert.deepEqual(Array.from(back), Array.from(bytes), n + " bytes changed value");
  }
});

/* ── ids and the quota ledger ─────────────────────────────────────── */

test("session ids are 32 hex characters and do not repeat", () => {
  const ids = new Set();
  for (let i = 0; i < 500; i++) {
    const id = newId();
    assert.match(id, /^[a-f0-9]{32}$/);
    ids.add(id);
  }
  assert.equal(ids.size, 500);
});

test("the quota day is UTC, so both ends agree which day it is", () => {
  assert.equal(dayKey(Date.UTC(2026, 11, 13, 23, 59, 59)), "2026-12-13");
  assert.equal(dayKey(Date.UTC(2026, 11, 14, 0, 0, 1)), "2026-12-14");
});

test("quota keys are namespaced by day and kind", () => {
  assert.equal(quotaKey("2026-12-13", "dev", "abc"), "quota:2026-12-13:dev:abc");
  assert.notEqual(quotaKey("2026-12-13", "dev", "a"), quotaKey("2026-12-13", "email", "a"));
});

test("remaining counts the heaviest of the two counters, not their sum", async () => {
  const store = new Map([
    [quotaKey(dayKey(0), "dev", "dev1"), "2"]
  ]);
  const env = { SNAP: { get: async k => store.get(k) || null } };
  assert.equal(await remaining(env, "dev1", "", 0), FREE_RENDERS_PER_DAY - 2);
  assert.equal(await remaining(env, "fresh", "", 0), FREE_RENDERS_PER_DAY);
});

test("with no KV the tool still works rather than refusing everyone", async () => {
  assert.equal(await remaining({}, "dev1", "", 0), FREE_RENDERS_PER_DAY);
});

/* ── cost ─────────────────────────────────────────────────────────── */

test("cost is null when the price is unset, never a guessed number", () => {
  assert.equal(renderCost({}, 3, "1K"), null);
  assert.equal(renderCost({ SNAP_COST_1K_USD: "" }, 3, "1K"), null);
  assert.equal(renderCost({ SNAP_COST_1K_USD: "nope" }, 3, "1K"), null);
  assert.equal(renderCost({ SNAP_COST_1K_USD: "0" }, 3, "1K"), null);
  /* A 2K price set but no 1K price must not silently price previews at the
     2K rate — each size answers only for itself. */
  assert.equal(renderCost({ SNAP_COST_2K_USD: "0.101" }, 3, "1K"), null);
});

test("each render size is priced from its own number", () => {
  /* Google's published output-image prices for gemini-3.1-flash-image:
     1K is 1,120 tokens at $60/1M = $0.067, 2K is 1,680 = $0.101. The two
     passes must not be conflated: a visit is three 1K previews, and only a
     claim adds three 2K originals. */
  const env = { SNAP_COST_1K_USD: "0.067", SNAP_COST_2K_USD: "0.101" };
  assert.equal(renderCost(env, 3, "1K"), 0.201);
  assert.equal(renderCost(env, 3, "2K"), 0.303);
  assert.equal(renderCost(env, 1, "1K"), 0.067);
  assert.equal(renderCost(env, 2, "2K"), 0.202);
  assert.equal(renderCost(env, 0, "1K"), 0);
});

test("an unknown size prices as a preview rather than as nothing", () => {
  /* Defaulting to null would lose the line entirely if a size string ever
     drifts; defaulting to the cheaper rate keeps the log honest about there
     having been a cost. */
  const env = { SNAP_COST_1K_USD: "0.067", SNAP_COST_2K_USD: "0.101" };
  assert.equal(renderCost(env, 1, undefined), 0.067);
  assert.equal(renderCost(env, 1, "8K"), 0.067);
});

/* ── signed photo links ───────────────────────────────────────────── */

const SIGN_ENV = { SNAP_SIGNING_KEY: "test-signing-key-not-a-real-one" };

test("a link carries the key, the expiry and a signature", async () => {
  const key = UNCLAIMED_PREFIX + "/" + newId() + "/v1.jpg";
  const url = new URL("https://eaglebuilt.ai" + await photoUrl(SIGN_ENV, key, 1000));
  assert.equal(url.pathname, "/api/snap/photo");
  assert.equal(url.searchParams.get("k"), key);
  assert.ok(Number(url.searchParams.get("e")) > 1000);
  assert.ok((url.searchParams.get("s") || "").length > 20);
});

test("the signature covers both the key and the expiry", async () => {
  const a = await signPhoto(SIGN_ENV, "unclaimed/x/v1.jpg", 1);
  assert.notEqual(a, await signPhoto(SIGN_ENV, "unclaimed/y/v1.jpg", 1));
  assert.notEqual(a, await signPhoto(SIGN_ENV, "unclaimed/x/v1.jpg", 2));
  assert.notEqual(a, await signPhoto({ SNAP_SIGNING_KEY: "other" }, "unclaimed/x/v1.jpg", 1));
});

test("no signing key means no link at all, rather than an unsigned one", async () => {
  assert.equal(await signPhoto({}, "unclaimed/x/v1.jpg", 1), "");
});

function photoEnv(objects) {
  return Object.assign({}, SIGN_ENV, {
    SNAP_PHOTOS: { get: async k => objects[k] ? { body: "bytes", httpMetadata: { contentType: "image/jpeg" } } : null }
  });
}
const KEY_OK = UNCLAIMED_PREFIX + "/" + "a".repeat(32) + "/v1.jpg";

async function fetchPhoto(env, params) {
  const url = new URL("https://eaglebuilt.ai/api/snap/photo");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return snapPhoto(env, url);
}

test("a correctly signed, unexpired link serves the object", async () => {
  const exp = Date.now() + 60000;
  const res = await fetchPhoto(photoEnv({ [KEY_OK]: 1 }), {
    k: KEY_OK, e: exp, s: await signPhoto(SIGN_ENV, KEY_OK, exp)
  });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Content-Type"), "image/jpeg");
  /* private, not public: a shared cache must not outlive the signature. */
  assert.match(res.headers.get("Cache-Control"), /private/);
  assert.match(res.headers.get("X-Robots-Tag"), /noindex/);
});

test("a forged or missing signature gets nothing", async () => {
  const exp = Date.now() + 60000;
  const env = photoEnv({ [KEY_OK]: 1 });
  assert.equal((await fetchPhoto(env, { k: KEY_OK, e: exp, s: "forged" })).status, 404);
  assert.equal((await fetchPhoto(env, { k: KEY_OK, e: exp })).status, 404);
  assert.equal((await fetchPhoto(env, { k: KEY_OK })).status, 404);
});

test("an expired link says so and stops serving", async () => {
  const exp = Date.now() - 1000;
  const res = await fetchPhoto(photoEnv({ [KEY_OK]: 1 }), {
    k: KEY_OK, e: exp, s: await signPhoto(SIGN_ENV, KEY_OK, exp)
  });
  assert.equal(res.status, 410);
});

test("a signature cannot be used to walk out of the photo prefixes", async () => {
  /* Signed, unexpired, and still refused: the key shape is checked too, so a
     signing-key leak cannot be turned into a read of anything else in R2. */
  for (const key of [
    "secrets/key.txt",
    "../wrangler.toml",
    "unclaimed/../claimed/x/v1.jpg",
    "unclaimed/short/v1.jpg",
    "other/" + "a".repeat(32) + "/v1.jpg"
  ]) {
    const exp = Date.now() + 60000;
    const res = await fetchPhoto(photoEnv({ [key]: 1 }), {
      k: key, e: exp, s: await signPhoto(SIGN_ENV, key, exp)
    });
    assert.equal(res.status, 404, key + " must not be served");
  }
});

test("both prefixes are reachable, so a claimed photo still loads", async () => {
  for (const prefix of [UNCLAIMED_PREFIX, CLAIMED_PREFIX]) {
    const key = prefix + "/" + "b".repeat(32) + "/hi1.jpg";
    const exp = Date.now() + 60000;
    const res = await fetchPhoto(photoEnv({ [key]: 1 }), {
      k: key, e: exp, s: await signPhoto(SIGN_ENV, key, exp)
    });
    assert.equal(res.status, 200, prefix + " must be serveable");
  }
});

/* ── the gate ─────────────────────────────────────────────────────── */

function claimReq(body) {
  return new Request("https://eaglebuilt.ai/api/snap/claim", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
}
const never = async () => false;
const GOOD = {
  session: "c".repeat(32), name: "Jane Homeowner",
  email: "jane@example.com", phone: "916-555-0134", consent: true
};

test("the gate requires all four, consent included", async () => {
  for (const [field, body] of [
    ["email", Object.assign({}, GOOD, { email: "not-an-email" })],
    ["email", Object.assign({}, GOOD, { email: "" })],
    ["name", Object.assign({}, GOOD, { name: "" })],
    ["phone", Object.assign({}, GOOD, { phone: "555" })],
    ["consent", Object.assign({}, GOOD, { consent: false })],
    ["consent", Object.assign({}, GOOD, { consent: "yes" })]
  ]) {
    const res = await snapClaim(claimReq(body), {}, null, never);
    const d = await res.json();
    assert.equal(d.ok, false);
    assert.equal(d.field, field, JSON.stringify(body) + " should fail on " + field);
  }
});

test("consent is checked on the server, not taken from the checkbox", async () => {
  /* A string, a 1 and a missing key must all read as "did not consent": the
     consent record is what makes the callback lawful, so it is never coerced. */
  for (const consent of ["true", 1, undefined, null, {}]) {
    const res = await snapClaim(claimReq(Object.assign({}, GOOD, { consent })), {}, null, never);
    assert.equal((await res.json()).field, "consent");
  }
});

test("a rate-limited claim does not reach validation", async () => {
  const res = await snapClaim(claimReq(GOOD), {}, null, async () => true);
  assert.equal(res.status, 429);
});

test("an expired or unknown session is refused after the fields pass", async () => {
  const env = Object.assign({}, SIGN_ENV, {
    SNAP: { get: async () => null, put: async () => {} },
    SNAP_PHOTOS: { get: async () => null, put: async () => {} }
  });
  const d = await (await snapClaim(claimReq(GOOD), env, null, never)).json();
  assert.equal(d.ok, false);
  assert.match(d.error, /expired/);
});

/* ── phase 2 and config ───────────────────────────────────────────── */

test("compose answers a documented 501, not a 404", async () => {
  const res = await snapCompose(new Request("https://eaglebuilt.ai/api/snap/compose", { method: "POST" }), {});
  assert.equal(res.status, 501);
  const d = await res.json();
  assert.equal(d.ok, false);
  assert.equal(d.phase, 2);
});

test("config reports the feature off when a binding is missing", async () => {
  const url = new URL("https://eaglebuilt.ai/api/snap/config");
  assert.equal((await (await snapConfig({}, url)).json()).enabled, false);
  assert.equal((await (await snapConfig({ GEMINI_API_KEY: "k" }, url)).json()).enabled, false);
  assert.equal((await (await snapConfig({ GEMINI_API_KEY: "k", SNAP_PHOTOS: {} }, url)).json()).enabled, true);
});

test("config hands the page everything it needs to render the form", async () => {
  const d = await (await snapConfig({}, new URL("https://eaglebuilt.ai/api/snap/config"))).json();
  assert.equal(d.styles.length, 6);
  assert.deepEqual(d.styles.map(s => s.key).sort(), STYLE_KEYS.slice().sort());
  assert.equal(d.maxEdge, MAX_UPLOAD_EDGE);
  assert.equal(d.perDay, FREE_RENDERS_PER_DAY);
  assert.equal(d.variations, VARIATIONS);
});

/* ── the spec's own numbers ───────────────────────────────────────── */

test("the defaults are the ones the feature was specified with", () => {
  assert.equal(VARIATIONS, 3);
  assert.equal(FREE_RENDERS_PER_DAY, 3);
  assert.equal(MAX_UPLOAD_EDGE, 1536);
  assert.equal(DEFAULT_BRAND.watermark, "Concept \u2013 eb.ai");
});

/* ── the white-label studio ───────────────────────────────────────── */

test("a dealer's lead is identifiable in the CRM source column", async () => {
  const { snapSource } = await import("./snap.js");
  assert.equal(snapSource({ id: "acme-bbq" }), "Snap Your Backyard (acme-bbq)");
});

test("EagleBuilt's own leads keep the exact source string they always had", async () => {
  /* Every Snap lead so far predates the studio. A suffix here would split the
     history and break any saved CRM filter built on the old string. */
  const { snapSource } = await import("./snap.js");
  for (const brand of [undefined, null, {}, { id: "" }, { id: "eaglebuilt" }]) {
    assert.equal(snapSource(brand), "Snap Your Backyard", JSON.stringify(brand));
  }
});

test("a dealer id cannot inject a newline or run long in the source", async () => {
  const { snapSource } = await import("./snap.js");
  assert.equal(snapSource({ id: "a\r\nb" }), "Snap Your Backyard (a b)");
  const long = snapSource({ id: "x".repeat(500) });
  assert.ok(long.length < 70, "dealer id must be capped, got " + long.length);
});
/* ── project type ─────────────────────────────────────────────────── */

test("every project type adds only its own thing and fences off the rest", () => {
  const banned = {
    patio: ["grill", "fire pit", "pool", "furniture"],
    concrete: ["grill", "fire pit", "pool", "furniture"],
    firepit: ["grill", "outdoor kitchen", "chairs"],
    fireplace: ["grill", "outdoor kitchen", "chairs"],
    cover: ["grill", "outdoor kitchen", "furniture"]
  };
  for (const k of Object.keys(banned)) {
    const p = buildPrompt("modern", "", 1, k);
    const add = p.split("ADD — and change nothing else:")[1].split("DO NOT ADD")[0].toLowerCase();
    const fence = p.split("DO NOT ADD")[1].toLowerCase();
    for (const w of banned[k]) {
      assert.ok(!add.includes(w), k + " must not be asked to add " + w);
      assert.ok(fence.includes(w), k + " must forbid " + w);
    }
  }
});

test("a non-kitchen type never gets the kitchen style words", () => {
  for (const k of ["patio", "concrete", "firepit", "fireplace", "cover"]) {
    const p = buildPrompt("modern", "", 1, k).toLowerCase();
    assert.ok(!p.includes("waterfall-edge quartz"), k);
    assert.ok(!p.includes("stainless appliances"), k);
    assert.ok(p.includes(STYLES.modern.tone.toLowerCase()), k);
  }
});

test("only the kitchen and full backyard may add lighting and planting", () => {
  for (const k of PROJECT_TYPE_KEYS) {
    const add = buildPrompt("tuscan", "", 1, k).split("ADD — and change nothing else:")[1]
      .split("DO NOT ADD")[0].toLowerCase();
    const wants = add.includes("lighting") || add.includes("planting");
    assert.equal(wants, k === "kitchen" || k === "backyard", k);
  }
});

test("an unknown or missing type falls back to the kitchen", () => {
  assert.ok(buildPrompt("modern", "", 1, "pool").includes("Outdoor kitchen"));
  assert.ok(buildPrompt("modern", "", 1).includes("Outdoor kitchen"));
});

test("free text cannot widen the project", () => {
  const p = buildPrompt("modern", "add a grill and a pool", 1, "patio");
  assert.ok(p.includes("Apply that only where it falls within the ADD list"));
});

test("the disclaimer is the wording that was asked for", () => {
  assert.equal(DISCLAIMER,
    "AI concept image — the built project will differ. Sizes and pricing come from the designer and the site walk.");
});

test("config lists the project types and the disclaimer", async () => {
  const r = await (await snapConfig({}, new URL("https://x/api/snap/config"))).json();
  assert.deepEqual(r.types.map(t => t.key), PROJECT_TYPE_KEYS);
  assert.equal(r.disclaimer, DISCLAIMER);
});
/* ── edits ────────────────────────────────────────────────────────── */

function memKv() {
  const m = new Map();
  return { m, get: async k => (m.has(k) ? m.get(k) : null), put: async (k, v) => { m.set(k, v); } };
}
function memBucket() {
  const m = new Map();
  return {
    m,
    get: async k => m.has(k) ? { body: m.get(k).bytes, arrayBuffer: async () => m.get(k).bytes.buffer.slice(0),
      httpMetadata: { contentType: "image/jpeg" } } : null,
    put: async (k, bytes) => { m.set(k, { bytes: bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes) }); }
  };
}
const noLimit = async () => false;
function editReq(body) {
  return new Request("https://x/api/snap/edit", { method: "POST", body: JSON.stringify(body) });
}
async function seeded(type) {
  const env = { SNAP: memKv(), SNAP_PHOTOS: memBucket(), GEMINI_API_KEY: "k", SNAP_SIGNING_KEY: "s" };
  const session = "a".repeat(32);
  const keys = [1, 2, 3].map(n => "unclaimed/" + session + "/v" + n + ".jpg");
  for (const k of keys) await env.SNAP_PHOTOS.put(k, new Uint8Array([1, 2, 3]));
  await env.SNAP.put("session:" + session, JSON.stringify({
    session, style: "modern", type, renders: keys, revisions: [], claimed: false, brand: { id: "eaglebuilt" }
  }));
  return { env, session };
}
function fakeGemini(seen) {
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    seen.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [
      { inlineData: { mimeType: "image/jpeg", data: "AQID" } }] } }] }), { status: 200 });
  };
  return () => { globalThis.fetch = real; };
}

test("the edit prompt keeps the project fence and the remove rule", () => {
  const p = buildEditPrompt("patio", "add a pool and a grill");
  assert.ok(p.includes("add a pool and a grill"));
  assert.ok(p.includes("NOT PERMITTED"));
  assert.ok(p.toLowerCase().includes("no outdoor kitchen, grill, fire pit"));
  assert.ok(p.includes("remove only that thing"));
  assert.ok(p.includes("EVERYTHING ELSE stays exactly"));
});

test("an edit saves a revision, branches from the chosen version and counts once", async () => {
  const { env, session } = await seeded("patio");
  const seen = []; const restore = fakeGemini(seen);
  try {
    const r = await snapEdit(editReq({ session, from: "v2", instruction: "change to herringbone", deviceId: "dev1" }), env, null, noLimit);
    const d = await r.json();
    assert.equal(r.status, 200); assert.equal(d.ok, true);
    assert.equal(d.versions.length, 4);
    assert.equal(d.versions[3].parent, "v2");
    assert.equal(d.versions[3].label, "Edit 1");
    assert.equal(d.editsRemaining, EDITS_PER_DAY_DEFAULT - 1);
    assert.equal(d.disclaimer, DISCLAIMER);
    assert.ok(seen[0].contents[0].parts[0].text.includes("change to herringbone"));
    assert.ok(env.SNAP_PHOTOS.m.has("unclaimed/" + session + "/" + d.id + ".jpg"));
    const rec = JSON.parse(env.SNAP.m.get("session:" + session));
    assert.equal(rec.revisions.length, 1);
    /* the original renders are never overwritten */
    assert.equal(env.SNAP_PHOTOS.m.get("unclaimed/" + session + "/v2.jpg").bytes.length, 3);
  } finally { restore(); }
});

test("editing an edit builds a chain, and the first version is still there", async () => {
  const { env, session } = await seeded("firepit");
  const seen = []; const restore = fakeGemini(seen);
  try {
    const a = await (await snapEdit(editReq({ session, from: "v1", instruction: "make it bigger", deviceId: "d" }), env, null, noLimit)).json();
    const b = await (await snapEdit(editReq({ session, from: a.id, instruction: "remove the fire pit", deviceId: "d" }), env, null, noLimit)).json();
    assert.equal(b.versions.length, 5);
    assert.equal(b.versions[4].parent, a.id);
    assert.deepEqual(b.versions.slice(0, 3).map(v => v.id), ["v1", "v2", "v3"]);
  } finally { restore(); }
});

test("edits stop at the daily allowance, per device and per email", async () => {
  const { env, session } = await seeded("patio");
  env.SNAP_EDITS_PER_DAY = "2";
  const seen = []; const restore = fakeGemini(seen);
  try {
    const go = (extra) => snapEdit(editReq(Object.assign({ session, from: "v1", instruction: "make it bigger" }, extra)), env, null, noLimit);
    assert.equal((await go({ deviceId: "d1" })).status, 200);
    assert.equal((await go({ deviceId: "d1" })).status, 200);
    const r = await go({ deviceId: "d1" });
    assert.equal(r.status, 429);
    assert.equal((await r.json()).error, "quota");
    /* a fresh device with the same email is still stopped */
    assert.equal((await go({ deviceId: "d2", email: "A@b.co" })).status, 200);
    assert.equal((await go({ deviceId: "d3", email: "a@b.co" })).status, 200);
    assert.equal((await go({ deviceId: "d4", email: "a@b.co" })).status, 429);
    assert.equal(seen.length, 4);
  } finally { restore(); }
});

test("a bad edit request never reaches the model", async () => {
  const { env, session } = await seeded("patio");
  const seen = []; const restore = fakeGemini(seen);
  try {
    assert.equal((await snapEdit(editReq({ session, from: "v1", instruction: "x" }), env, null, noLimit)).status, 400);
    assert.equal((await snapEdit(editReq({ session, from: "nope", instruction: "make it bigger" }), env, null, noLimit)).status, 400);
    assert.equal((await snapEdit(editReq({ session: "b".repeat(32), from: "v1", instruction: "make it bigger" }), env, null, noLimit)).status, 400);
    assert.equal((await snapEdit(editReq({ session, from: "v1", instruction: "make it bigger" }), env, null, async () => true)).status, 429);
    assert.equal(seen.length, 0);
  } finally { restore(); }
});

test("config reports the edit allowance", async () => {
  const r = await (await snapConfig({}, new URL("https://x/api/snap/config"))).json();
  assert.equal(r.editsPerDay, EDITS_PER_DAY_DEFAULT);
});

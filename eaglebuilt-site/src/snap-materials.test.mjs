import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  PICKERS, VENEERS, COUNTERS, MAX_APPLIANCES, materialsCatalog, cleanMaterials,
  materialLines, materialsBlock, materialLabels
} from "./snap-materials.js";
import { APPLIANCES } from "./snap-appliances.js";
import { slice } from "../tools/build-snap-appliances.mjs";
import { buildPrompt, buildEditPrompt, snapRender, PROJECT_TYPE_KEYS } from "./snap.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DESIGNER = fs.readFileSync(path.join(ROOT, "site/design/app/index.html"), "utf8");

test("the appliance list is the committed slice of data/cutouts.json, nothing else", () => {
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, "data/cutouts.json"), "utf8"));
  assert.deepEqual(APPLIANCES, slice(data));
  assert.ok(APPLIANCES.length > 100);
});

test("every veneer and countertop named here still exists in the designer's own table", () => {
  for (const v of VENEERS) assert.ok(DESIGNER.includes('k:"' + v.k + '"') && DESIGNER.includes(v.n), v.n);
  const counterNames = { granite: "Granite (3cm)", quartz: "Quartz (3cm)", quartzite: "Quartzite (3cm)", tilep: "Porcelain tile",
    concretelg: "Light grey concrete", concretedg: "Dark grey concrete", concrete2: "color concrete" };
  for (const c of COUNTERS) assert.ok(DESIGNER.includes('k:"' + c.k + '"') && DESIGNER.includes(counterNames[c.k]), c.n);
});

test("the catalog the page gets carries no price, rate or dollar sign", () => {
  const s = JSON.stringify(materialsCatalog());
  assert.ok(!/\$|\bprices?\b|\brates?\b|\bcosts?\b|\bmsrp\b/i.test(s));
});

test("every project type has a picker list, and the patio cover has none", () => {
  for (const k of PROJECT_TYPE_KEYS) assert.ok(Array.isArray(PICKERS[k]), k);
  assert.deepEqual(PICKERS.cover, []);
});

test("a pick only survives on a project type that shows it", () => {
  const all = { paver: { unit: "holland48", pattern: "herring90", blend: "gray" },
    concrete: { finish: "stamped", stamp: "ashlar", colour: "buff" },
    veneer: "stack", counter: "granite", appliances: ["Blaze|BLZ-4BCM"] };
  assert.deepEqual(Object.keys(cleanMaterials("patio", all)), ["paver"]);
  assert.deepEqual(Object.keys(cleanMaterials("concrete", all)), ["concrete"]);
  assert.deepEqual(Object.keys(cleanMaterials("kitchen", all)).sort(), ["appliances", "counter", "veneer"]);
  assert.deepEqual(Object.keys(cleanMaterials("firepit", all)), ["veneer"]);
  assert.deepEqual(cleanMaterials("cover", all), {});
  assert.deepEqual(Object.keys(cleanMaterials("backyard", all)).sort(), ["appliances", "counter", "paver", "veneer"]);
});

test("made-up keys, impossible patterns and too many appliances are dropped", () => {
  assert.deepEqual(cleanMaterials("kitchen", { veneer: "gold", counter: "marble", appliances: ["Acme|X1"] }), {});
  /* herringbone does not close on a 6x9, so it is never accepted for it */
  assert.equal(cleanMaterials("patio", { paver: { unit: "u69", pattern: "herring90" } }).paver.pattern, null);
  assert.equal(cleanMaterials("patio", { paver: { unit: "holland48", pattern: "herring90" } }).paver.pattern, "herring90");
  assert.equal(cleanMaterials("concrete", { concrete: { finish: "broom", stamp: "ashlar" } }).concrete.stamp, null);
  const many = APPLIANCES.slice(0, 9).map(a => a[1] + "|" + a[2]);
  assert.equal(cleanMaterials("kitchen", { appliances: many }).appliances.length, MAX_APPLIANCES);
  assert.deepEqual(cleanMaterials("kitchen", "nonsense"), {});
});

test("a pick is worded as how it looks, and the fence stays in the prompt", () => {
  const sel = cleanMaterials("kitchen", { veneer: "stack", counter: "granite", appliances: ["Blaze|BLZ-4BCM"] });
  const p = buildPrompt("modern", "", 1, "kitchen", sel);
  assert.ok(p.includes("MATERIALS the homeowner chose"));
  assert.ok(p.includes("ledgestone"));
  assert.ok(p.includes("never whether it exists"));
  assert.ok(p.includes("DO NOT ADD"));
  assert.ok(p.includes("do not print any brand text"));
});

test("no pick, no materials block", () => {
  assert.ok(!buildPrompt("modern", "", 1, "patio", {}).includes("MATERIALS"));
  assert.ok(!buildPrompt("modern", "", 1, "patio").includes("MATERIALS"));
});

test("an edit keeps the chosen materials unless the sentence changes them", () => {
  const sel = cleanMaterials("patio", { paver: { unit: "holland48", pattern: "herring90", blend: "gray" } });
  const p = buildEditPrompt("patio", "make it bigger", sel);
  assert.ok(p.includes("keep them exactly, unless the homeowner's instruction changes one"));
  assert.ok(p.includes("Herringbone 90".toLowerCase()));
  assert.ok(!buildEditPrompt("patio", "make it bigger").includes("MATERIALS"));
});

test("labels for the CRM name what was picked", () => {
  const sel = cleanMaterials("kitchen", { veneer: "cult", counter: "quartz" });
  assert.deepEqual(materialLabels(sel), ["Fieldstone veneer", "Quartz counter"]);
});

test("a render sends the cleaned picks to the model and stores them for edits and the claim", async () => {
  const kv = { m: new Map(), get: async k => kv.m.has(k) ? kv.m.get(k) : null, put: async (k, v) => { kv.m.set(k, v); } };
  const bucket = { m: new Map(), put: async (k, b) => { bucket.m.set(k, b); } };
  const env = { SNAP: kv, SNAP_PHOTOS: bucket, GEMINI_API_KEY: "k", SNAP_SIGNING_KEY: "s" };
  const seen = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (u, init) => {
    seen.push(JSON.parse(init.body).contents[0].parts[0].text);
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: "image/jpeg", data: "AQID" } }] } }] }));
  };
  try {
    const form = new FormData();
    form.append("photo", new File([new Uint8Array([1, 2, 3])], "y.jpg", { type: "image/jpeg" }));
    form.append("type", "patio");
    form.append("deviceId", "dev");
    /* a grill and a veneer are not allowed on a patio job and must vanish */
    form.append("materials", JSON.stringify({ paver: { unit: "holland48", pattern: "herring90", blend: "gray" },
      appliances: ["Blaze|BLZ-4BCM"], veneer: "stack" }));
    const r = await snapRender(new Request("https://x/api/snap/render", { method: "POST", body: form }), env, null, async () => false);
    const d = await r.json();
    assert.equal(d.ok, true);
    assert.equal(seen.length, 3);
    for (const t of seen) {
      assert.ok(t.includes("Herringbone 90".toLowerCase()) || t.toLowerCase().includes("herringbone 90"));
      assert.ok(!t.includes("Blaze") && !t.includes("ledgestone"));
    }
    const rec = JSON.parse(kv.m.get("session:" + d.session));
    assert.deepEqual(Object.keys(rec.materials), ["paver"]);
  } finally { globalThis.fetch = real; }
});

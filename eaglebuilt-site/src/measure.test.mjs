import { test } from "node:test";
import assert from "node:assert/strict";
import {
  NOTE_AERIAL, NOTE_MANUAL, FT_PER_M, frameBBox, ftPerPixel, pixelsToFeet, areaSqft, perimeterFt, bounds,
  selfIntersects, rectPoly, slopeInfo, yardPrefill, buildDxf, buildPdf, pickScale, feetToLatLon,
  YARD_MAX_FT, YARD_MIN_FT
} from "../site/measure/geometry.js";
import { cleanAddress, firstMatch, measureEnabled, measureConfig, measureGeocode } from "./measure.js";
import { readFileSync } from "node:fs";

const L = [[0, 0], [30, 0], [30, 10], [10, 10], [10, 20], [0, 20]];   // an L, 400 sq ft

test("the note John specified is word for word", () => {
  assert.equal(NOTE_AERIAL, "Drawn from aerial imagery \u2014 verify on site.");
  assert.ok(/verify on site/.test(NOTE_MANUAL) && !/aerial/i.test(NOTE_MANUAL));
});

test("area and perimeter of a rectangle and an L", () => {
  assert.equal(areaSqft(rectPoly(40, 30)), 1200);
  assert.equal(perimeterFt(rectPoly(40, 30)), 140);
  assert.equal(areaSqft(L), 400);
  assert.equal(perimeterFt(L), 100);
  assert.equal(areaSqft(L.slice().reverse()), 400);          // winding order does not matter
});

test("a bow-tie is refused, an L is not", () => {
  assert.equal(selfIntersects([[0, 0], [10, 10], [10, 0], [0, 10]]), true);
  assert.equal(selfIntersects(L), false);
  assert.equal(selfIntersects(rectPoly(5, 5)), false);
});

test("pixels to feet uses the frame, and 100 m across 800 px is 0.41 ft a pixel", () => {
  assert.ok(Math.abs(ftPerPixel(100, 800) - 100 * FT_PER_M / 800) < 1e-9);
  const f = pixelsToFeet([[800, 400]], 100, 800)[0];
  assert.ok(Math.abs(f[0] - 328.084) < 0.01 && Math.abs(f[1] - 164.042) < 0.01);
});

test("the aerial frame is centred and about square on the ground", () => {
  const b = frameBBox(38.7445, -121.1615, 100);
  assert.ok(Math.abs((b.minLat + b.maxLat) / 2 - 38.7445) < 1e-9);
  const heightM = (b.maxLat - b.minLat) * 111320;
  const widthM = (b.maxLon - b.minLon) * 111320 * Math.cos(38.7445 * Math.PI / 180);
  assert.ok(Math.abs(heightM - 100) < 0.01 && Math.abs(widthM - 100) < 0.01);
});

test("feet back to lat/lon: the frame centre is the address", () => {
  const c = { lat: 38.7445, lon: -121.1615 };
  const mid = feetToLatLon([100 * FT_PER_M / 2, 100 * FT_PER_M / 2], c, 100);
  assert.ok(Math.abs(mid.lat - c.lat) < 1e-9 && Math.abs(mid.lon - c.lon) < 1e-9);
  const top = feetToLatLon([100 * FT_PER_M / 2, 0], c, 100);
  assert.ok(top.lat > c.lat);                                  // y down on screen is south
});

test("slope is a label with its cut-offs, and never a number to price from", () => {
  const sq = rectPoly(50, 50);
  assert.equal(slopeInfo([100, 100.5, 100.2, 100.1], sq).label, "flat");
  assert.equal(slopeInfo([100, 104, 100, 102], sq).label, "mild");
  assert.equal(slopeInfo([100, 112, 100, 106], sq).label, "steep");
  assert.equal(slopeInfo([100, NaN, 100, 100], sq), null);     // a missing height is "unknown", not flat
});

test("yard prefill keeps the measured area and stays inside the yard", () => {
  const p = yardPrefill(400, 30, 20, "patio");
  assert.equal(p.yardW, 360); assert.equal(p.yardD, 240);
  const a = p.item.w * p.item.d / 144;
  assert.ok(Math.abs(a - 400) / 400 < 0.01, "area " + a);
  assert.ok(p.item.x >= 0 && p.item.y >= 0 && p.item.x + p.item.w <= p.yardW && p.item.y + p.item.d <= p.yardD);
  assert.equal(p.item.mat, "standard");
  assert.equal(yardPrefill(400, 30, 20, "concrete").item.mat, "broom");
});

test("yard prefill clamps what the designer cannot hold", () => {
  const big = yardPrefill(1e9, 5000, 5000, "patio");
  assert.equal(big.yardW, YARD_MAX_FT * 12);
  const tiny = yardPrefill(5, 1, 1, "patio");
  assert.equal(tiny.yardW, YARD_MIN_FT * 12);
  assert.ok(tiny.item.w >= 24);
});

test("the designer's finish keys exist (so a prefill cannot name a surface it lacks)", () => {
  const src = readFileSync(new URL("../site/design/yard/concrete-finishes.js", import.meta.url), "utf8");
  assert.ok(/k:\s*"broom"/.test(src), "broom finish");
  const html = readFileSync(new URL("../site/design/yard/index.html", import.meta.url), "utf8");
  assert.ok(/k:"standard"/.test(html));
});

test("DXF: R12 shell, closed polyline of every corner, y flipped to CAD, note present", () => {
  const d = buildDxf(L, { projectType: "Patio / pavers", note: NOTE_AERIAL, date: "2026-12-17" });
  const lines = d.split("\r\n");
  assert.equal(lines[0], "0"); assert.equal(lines[1], "SECTION");
  assert.ok(d.includes("AC1009")); assert.ok(d.trimEnd().endsWith("EOF"));
  assert.equal((d.match(/\r\nVERTEX\r\n/g) || []).length, 6);
  assert.ok(d.includes("Drawn from aerial imagery - verify on site."));   // em dash is ASCII-safe in R12
  assert.ok(d.includes("Area 400 sq ft"));
  // y is flipped: the corner at (10, 20) feet becomes y = -20
  assert.ok(/\r\n10\r\n10\r\n20\r\n-20\r\n/.test(d));
  assert.ok(/[\x00-\x7f]*/.test(d) && ![...d].some(c => c.charCodeAt(0) > 126));
  assert.ok(d.includes("30.0 ft"));                                          // a dimension label
});

test("DXF carries the manual note when nothing was traced", () => {
  assert.ok(buildDxf(rectPoly(10, 10), { note: NOTE_MANUAL }).includes("not measured"));
});

test("PDF: valid shell, one page, the note and the scale are in the page", () => {
  const { bytes, scaleFtPerIn } = buildPdf(L, { projectType: "Patio / pavers", note: NOTE_AERIAL });
  const s = Buffer.from(bytes).toString("latin1");
  assert.ok(s.startsWith("%PDF-1.4")); assert.ok(s.trimEnd().endsWith("%%EOF"));
  assert.equal((s.match(/\/Type \/Page /g) || []).length, 1);
  assert.ok(s.includes("Drawn from aerial imagery \\227 verify on site."));
  assert.ok(s.includes("Scale 1 in = " + scaleFtPerIn + " ft"));
  const off = Number(/startxref\n(\d+)/.exec(s)[1]);
  assert.ok(s.slice(off).startsWith("xref"), "startxref points at the xref table");
  // every xref offset points at "N 0 obj"
  const rows = s.slice(off).split("\n").slice(3, 9);
  rows.forEach((r, i) => assert.ok(s.slice(Number(r.slice(0, 10))).startsWith((i + 1) + " 0 obj"), "obj " + (i + 1)));
  const len = Number(/\/Length (\d+)/.exec(s)[1]);
  const body = s.slice(s.indexOf("stream\n") + 7, s.indexOf("\nendstream"));
  assert.equal(body.length, len);
});

test("PDF scale really is to scale: the one-inch bar equals the stated feet", () => {
  const { bytes, scaleFtPerIn } = buildPdf(rectPoly(40, 30), {});
  const s = Buffer.from(bytes).toString("latin1");
  // the 40 ft side is drawn 40/scale inches = 72*40/scale points long
  const m = [...s.matchAll(/([\d.]+) ([\d.]+) m\n?([\d.]+) ([\d.]+) l/g)];
  assert.ok(m.length >= 1);
  const pts = [...s.matchAll(/([\d.]+) ([\d.]+) ([ml])\n/g)].slice(0, 2);
  const w = Math.abs(Number(pts[1][1]) - Number(pts[0][1]));
  assert.ok(Math.abs(w - 72 * 40 / scaleFtPerIn) < 0.05, "drawn " + w);
});

test("pickScale picks the most detailed standard scale that still fits the box", () => {
  assert.equal(pickScale(40, 30, 10, 6), 5);     // 5 ft/in: 8 x 6 in fits; 4 ft/in would need 10 x 7.5
  assert.equal(pickScale(1, 1, 10, 6), 1);
});

/* ---------- the Worker side ---------- */
test("the map flag is off unless MEASURE_MAP is on", async () => {
  assert.equal(measureEnabled({}), false);
  assert.equal(measureEnabled({ MEASURE_MAP: "off" }), false);
  assert.equal(measureEnabled({ MEASURE_MAP: "ON" }), true);
  assert.equal((await measureConfig({}).json()).mapEnabled, false);
  const r = await measureGeocode(new Request("https://x/api/measure/geocode?q=1+Main+St+Roseville"), {}, new URL("https://x/api/measure/geocode?q=1+Main+St+Roseville"), null);
  assert.equal(r.status, 404);
});

test("address cleaning and the geocoder reply keep only a point and a label", () => {
  assert.equal(cleanAddress("  123   Main St\nRoseville CA "), "123 Main St Roseville CA");
  assert.equal(cleanAddress("Roseville"), "");              // no street number
  assert.equal(cleanAddress("x".repeat(200) + "1"), "");
  assert.equal(firstMatch({ result: { addressMatches: [] } }), null);
  const m = firstMatch({ result: { addressMatches: [{ coordinates: { x: -121.2, y: 38.7 }, matchedAddress: "123 MAIN ST", tigerLine: { id: "SECRET" } }] } });
  assert.deepEqual(Object.keys(m).sort(), ["label", "lat", "lon"]);
});

test("geocode with the flag on: one lookup, nothing stored, rate limit honoured", async () => {
  const realFetch = globalThis.fetch; const seen = [];
  globalThis.fetch = async url => { seen.push(String(url)); return new Response(JSON.stringify({ result: { addressMatches: [{ coordinates: { x: -121.2, y: 38.7 }, matchedAddress: "123 MAIN ST" }] } })); };
  try {
    const env = { MEASURE_MAP: "on", SNAP: { put() { throw new Error("must not store"); } } };
    const u = new URL("https://x/api/measure/geocode?q=123+Main+St+Roseville");
    const ok = await measureGeocode(new Request(u), env, u, async () => false);
    assert.equal(ok.status, 200); assert.equal((await ok.json()).lat, 38.7);
    assert.equal(seen.length, 1); assert.ok(seen[0].startsWith("https://geocoding.geo.census.gov/"));
    const slow = await measureGeocode(new Request(u), env, u, async () => true);
    assert.equal(slow.status, 429);
    const bad = new URL("https://x/api/measure/geocode?q=Roseville");
    assert.equal((await measureGeocode(new Request(bad), env, bad, async () => false)).status, 400);
  } finally { globalThis.fetch = realFetch; }
});

test("the designer's hand-off reader and the page agree on the storage key", () => {
  const page = readFileSync(new URL("../site/measure/index.html", import.meta.url), "utf8");
  const yard = readFileSync(new URL("../site/design/yard/index.html", import.meta.url), "utf8");
  assert.ok(page.includes("eaglebuilt.measure.handoff") && yard.includes("eaglebuilt.measure.handoff"));
  assert.ok(page.includes("/design/yard/?measure=1") && /\[\?&\]measure=1/.test(yard));
  assert.ok(!/eaglebuilt\.design\.v2/.test(yard.slice(yard.indexOf("Arrived from"), yard.indexOf("Arrived from") + 2500)));
});

test("the Snap page offers the measure step and passes the project type through", () => {
  const snap = readFileSync(new URL("../site/snap/index.html", import.meta.url), "utf8");
  assert.ok(snap.includes('id="measureIt"') && snap.includes('"?type=" + encodeURIComponent(projectType)'));
  const page = readFileSync(new URL("../site/measure/index.html", import.meta.url), "utf8");
  for (const k of ["patio", "concrete", "kitchen", "firepit", "fireplace", "cover", "backyard"]) {
    assert.ok(page.includes('<option value="' + k + '">'), k + " is a project type on the measure page");
  }
});

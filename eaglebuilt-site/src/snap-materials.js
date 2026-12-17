/**
 * Snap Your Backyard — the real materials a visitor can pick.
 *
 * Every option here comes from a catalog EagleBuilt already prices from; none
 * is invented, and no price appears anywhere in this file or its output.
 *
 *   pavers      site/design/yard/paver-patterns.js    imported, single source
 *   concrete    site/design/yard/concrete-finishes.js imported, single source
 *   appliances  data/cutouts.json -> src/snap-appliances.js (generated slice)
 *   veneer      the VENEER table inside site/design/app/index.html
 *   counters    the COUNTERS table inside site/design/app/index.html
 *
 * The last two live inside a 6,000-line HTML file and cannot be imported, so
 * they are restated below with a one-line description taken from that table's
 * own course heights and swatch colours. snap-materials.test.mjs reads the
 * HTML and fails if a name here stops matching it.
 *
 * NOT here, because no data exists for them in this repo: cap / coping
 * materials, and patio cover styles and colours. Those pickers wait for real
 * lists rather than guessed ones.
 *
 * A pick changes how something LOOKS, never whether it exists. The prompt text
 * built here says so, and what a type may show at all stays decided by
 * PROJECT_TYPES in snap.js.
 */

import { UNITS, BLENDS, PATTERNS, patternsFor, unitOf, blendOf, patternOf } from "../site/design/yard/paver-patterns.js";
import { FINISHES, STAMPS, CONCRETE_COLOURS, finishOf, stampOf, colourOf } from "../site/design/yard/concrete-finishes.js";
import { APPLIANCES } from "./snap-appliances.js";

export const MAX_APPLIANCES = 4;

export const VENEERS = [
  { k: "stack",  n: "Ledgestone veneer",
    d: "stacked ledgestone veneer in low horizontal courses about 2.4 inches tall, muted grey and tan tones, tight joints" },
  { k: "cult",   n: "Fieldstone veneer",
    d: "cream and sand limestone fieldstone veneer, courses about 5.5 inches tall with irregular widths, tight joints" },
  { k: "flag",   n: "Flagstone veneer",
    d: "flagstone veneer in large flat pieces, courses about 9 inches tall, buff and grey tones" },
  { k: "brickw", n: "Chalk White brick veneer",
    d: "whitewashed brick veneer, mostly off-white with the odd grey brick and pale mortar joints" },
  { k: "brick",  n: "Thin brick veneer",
    d: "classic red-brown thin brick veneer in standard 2.67-inch courses" },
  { k: "tile",   n: "Porcelain tile veneer",
    d: "large-format porcelain tile veneer in charcoal and slate tones with fine joints" }
];

export const COUNTERS = [
  { k: "granite",    n: "Granite",             d: "a dark charcoal granite countertop" },
  { k: "quartz",     n: "Quartz",              d: "a warm white quartz countertop" },
  { k: "quartzite",  n: "Quartzite",           d: "a pale grey quartzite countertop" },
  { k: "tilep",      n: "Porcelain tile",      d: "a warm taupe porcelain tile countertop" },
  { k: "concretelg", n: "Light grey concrete", d: "a poured light grey concrete countertop" },
  { k: "concretedg", n: "Dark grey concrete",  d: "a poured dark grey concrete countertop" },
  { k: "concrete2",  n: "Colour concrete",     d: "a thin poured colour-concrete countertop in mid grey" }
];

const CAT_LABEL = {
  "grill": "Grill", "side burner": "Side burner", "griddle": "Griddle",
  "pizza oven": "Pizza oven", "refrigerator": "Refrigerator", "sink / bar center": "Sink / bar center"
};

/** Which pickers each project type shows. A type absent from a list gets no
 *  such picker, and a pick for it is dropped server-side as well. */
export const PICKERS = {
  patio:     ["paver"],
  concrete:  ["concrete"],
  kitchen:   ["veneer", "counter", "appliances"],
  firepit:   ["veneer"],
  fireplace: ["veneer"],
  cover:     [],
  backyard:  ["paver", "veneer", "counter", "appliances"]
};

const applianceId = a => a[1] + "|" + a[2];
const BY_ID = new Map(APPLIANCES.map(a => [applianceId(a), a]));

/** What the page needs to draw its pickers. No prices, no cutout sizes. */
export function materialsCatalog() {
  return {
    pickers: PICKERS,
    paver: {
      units: UNITS.map(u => ({ key: u.k, label: u.n, patterns: patternsFor(u.k).map(p => ({ key: p.k, label: p.n })) })),
      blends: BLENDS.map(b => ({ key: b.k, label: b.n, colors: b.c }))
    },
    concrete: {
      finishes: FINISHES.map(f => ({ key: f.k, label: f.n, stamped: !!f.stamped })),
      stamps: STAMPS.map(s => ({ key: s.k, label: s.n })),
      colours: CONCRETE_COLOURS.map(c => ({ key: c.k, label: c.n, color: c.c }))
    },
    veneers: VENEERS.map(v => ({ key: v.k, label: v.n })),
    counters: COUNTERS.map(c => ({ key: c.k, label: c.n })),
    appliances: {
      max: MAX_APPLIANCES,
      categories: Object.keys(CAT_LABEL).map(k => ({ key: k, label: CAT_LABEL[k] })),
      items: APPLIANCES.map(a => ({ id: applianceId(a), cat: a[0], brand: a[1], name: a[3] }))
    }
  };
}

const has = (list, k) => list.some(x => x.k === k);

/**
 * Keeps only picks that exist in a catalog AND are allowed for this project
 * type. Everything else is dropped silently: the page never sends a pick the
 * server would refuse, so a refusal here means a hand-built request.
 */
export function cleanMaterials(typeKey, raw) {
  const allowed = PICKERS[typeKey] || [];
  const m = raw && typeof raw === "object" ? raw : {};
  const out = {};

  if (allowed.includes("paver") && m.paver && typeof m.paver === "object") {
    const unit = has(UNITS, m.paver.unit) ? m.paver.unit : null;
    const blend = has(BLENDS, m.paver.blend) ? m.paver.blend : null;
    const pats = unit ? patternsFor(unit) : [];
    const pattern = pats.some(p => p.k === m.paver.pattern) ? m.paver.pattern : null;
    if (unit || blend || pattern) out.paver = { unit, pattern, blend };
  }
  if (allowed.includes("concrete") && m.concrete && typeof m.concrete === "object") {
    const finish = has(FINISHES, m.concrete.finish) ? m.concrete.finish : null;
    const stamp = finish && finishOf(finish).stamped && has(STAMPS, m.concrete.stamp) ? m.concrete.stamp : null;
    const colour = has(CONCRETE_COLOURS, m.concrete.colour) ? m.concrete.colour : null;
    if (finish || colour) out.concrete = { finish, stamp, colour };
  }
  if (allowed.includes("veneer") && has(VENEERS, m.veneer)) out.veneer = m.veneer;
  if (allowed.includes("counter") && has(COUNTERS, m.counter)) out.counter = m.counter;
  if (allowed.includes("appliances") && Array.isArray(m.appliances)) {
    const ids = [];
    for (const id of m.appliances) {
      if (typeof id === "string" && BY_ID.has(id) && !ids.includes(id)) ids.push(id);
      if (ids.length >= MAX_APPLIANCES) break;
    }
    if (ids.length) out.appliances = ids;
  }
  return out;
}

/** The sentences that go into the prompt, one per pick. */
export function materialLines(sel) {
  const lines = [];
  const p = sel && sel.paver;
  if (p) {
    const bits = [];
    if (p.unit) bits.push(unitOf(p.unit).n + " concrete pavers");
    else bits.push("concrete pavers");
    if (p.pattern) bits.push("laid in a " + patternOf(p.pattern).n.toLowerCase() + " pattern");
    if (p.blend) bits.push("in the " + blendOf(p.blend).n + " colour blend (tones close to " + blendOf(p.blend).c.join(", ") + ")");
    lines.push("Paver surface: " + bits.join(", ") + ".");
  }
  const c = sel && sel.concrete;
  if (c) {
    const bits = [];
    if (c.finish) bits.push(finishOf(c.finish).n.toLowerCase() + " finish");
    if (c.stamp) bits.push(stampOf(c.stamp).n.toLowerCase() + " stamp pattern");
    if (c.colour) bits.push(colourOf(c.colour).n.toLowerCase() + " colour (close to " + colourOf(c.colour).c + ")");
    lines.push("Concrete surface: poured concrete with a " + bits.join(", ") + ".");
  }
  if (sel && sel.veneer) lines.push("Stone cladding: " + VENEERS.find(v => v.k === sel.veneer).d + ".");
  if (sel && sel.counter) lines.push("Countertop: " + COUNTERS.find(v => v.k === sel.counter).d + ".");
  if (sel && sel.appliances) {
    for (const id of sel.appliances) {
      const a = BY_ID.get(id);
      const w = a[4] ? ", about " + Math.round(a[4]) + " inches wide at the cutout" : "";
      lines.push("Built-in " + a[0] + ": the " + a[3] + " by " + a[1] + w +
        ". Match its general form, size and burner or door layout; do not print any brand text on it.");
    }
  }
  return lines;
}

/** The block added to a render or edit prompt, or "" when nothing was picked. */
export function materialsBlock(sel, forEdit) {
  const lines = materialLines(sel);
  if (!lines.length) return "";
  return [
    forEdit
      ? "MATERIALS already in this design — keep them exactly, unless the homeowner's instruction changes one:"
      : "MATERIALS the homeowner chose — use exactly these:",
    lines.map(function (l) { return "- " + l; }).join("\n"),
    "A material or product choice changes how something looks, never whether it exists. " +
      "If a chosen item is not under ADD for this project, do not add it."
  ].join("\n");
}

/** Short labels for the CRM summary: what the lead actually picked. */
export function materialLabels(sel) {
  const out = [];
  const p = sel && sel.paver;
  if (p) out.push([p.unit && unitOf(p.unit).n, p.pattern && patternOf(p.pattern).n, p.blend && blendOf(p.blend).n].filter(Boolean).join(" · "));
  const c = sel && sel.concrete;
  if (c) out.push([c.finish && finishOf(c.finish).n, c.stamp && stampOf(c.stamp).n, c.colour && colourOf(c.colour).n].filter(Boolean).join(" · "));
  if (sel && sel.veneer) out.push(VENEERS.find(v => v.k === sel.veneer).n);
  if (sel && sel.counter) out.push(COUNTERS.find(v => v.k === sel.counter).n + " counter");
  if (sel && sel.appliances) sel.appliances.forEach(function (id) { const a = BY_ID.get(id); out.push(a[1] + " " + a[3]); });
  return out;
}

/**
 * Snap Your Backyard — photo-to-concept renders.
 *
 * A visitor photographs their yard, picks a style, optionally describes what
 * they want (typed or spoken), and gets three concept images with the outdoor
 * kitchen rendered into their own photo. The renders are watermarked concepts;
 * saving them or getting high-res costs a name, email and phone, which becomes
 * a CRM lead on the same path every other lead takes.
 *
 * Why the logic lives here rather than in worker.js: worker.js is already 1600
 * lines and every route in it is small. This one has a quota ledger, an object
 * store, a signing scheme and a cost log, and it is the piece most likely to
 * be lifted into the white-label studio. Keeping it in one module means the
 * studio imports one file.
 *
 * Bindings it needs (see wrangler.toml):
 *   SNAP_PHOTOS   R2   the photos and renders. PRIVATE — never a public bucket.
 *   SNAP          KV   quota counters, session records, the cost log.
 *   EAGLE_LIMITS  DO   per-IP burst limit, shared with chat and voice.
 *
 * Secrets:
 *   GEMINI_API_KEY      npx.cmd --yes wrangler secret put GEMINI_API_KEY
 *   SNAP_SIGNING_KEY    npx.cmd --yes wrangler secret put SNAP_SIGNING_KEY
 *
 * The API key is read here and never reaches the browser. The browser only
 * ever holds a session id and short-lived signed photo URLs.
 */

import { taggedSource } from "./service-area.js";
import { cleanMaterials, materialsBlock, materialLabels, materialsCatalog } from "./snap-materials.js";

/* ───────────────────────── configuration ───────────────────────── */

/**
 * "Nano Banana 2". Overridable with a var so a model swap is a deploy, not a
 * code change:  npx.cmd --yes wrangler secret put SNAP_MODEL  (or [vars]).
 * The REST shape below is the standard generateContent one and is shared by
 * every Gemini image model, so a newer id drops in without other edits.
 */
export const SNAP_MODEL_DEFAULT = "gemini-3.1-flash-image";
const GEMINI_HOST = "https://generativelanguage.googleapis.com";

/** How many concepts one render call returns. The spec asks for three. */
export const VARIATIONS = 3;

/** Free renders per calendar day, per email and per device. */
export const FREE_RENDERS_PER_DAY = 3;

/** Longest edge the browser is asked to send. Kept in step with the page. */
export const MAX_UPLOAD_EDGE = 1536;

/** Hard ceiling on the decoded photo. 1536px JPEG is ~400KB; 6MB is slack. */
const MAX_PHOTO_BYTES = 6 * 1024 * 1024;

/** Unclaimed photos live under this prefix and the R2 lifecycle rule deletes
 *  it after 30 days. Claiming copies the objects out from under the rule. */
export const UNCLAIMED_PREFIX = "unclaimed";
export const CLAIMED_PREFIX = "claimed";
export const UNCLAIMED_DAYS = 30;

/** A signed photo link is good for this long. Long enough to load the page
 *  and hand off to the designer, short enough that a copied URL goes stale. */
const LINK_TTL_MS = 60 * 60 * 1000;

/**
 * Styles the page offers. The prompt fragment is the whole difference between
 * them, so this table is the feature's tuning surface — edit the fragments,
 * not the prompt builder.
 */
export const STYLES = {
  modern: {
    label: "Modern",
    tone: "clean rectilinear forms, large-format porcelain and smooth concrete, matte black or charcoal accents, a crisp minimal look",
    prompt: "clean rectilinear forms, smooth stucco and large-format porcelain, " +
      "stainless appliances, a waterfall-edge quartz counter, matte black or " +
      "charcoal accents, linear planting of grasses and olive, crisp low-voltage " +
      "strip lighting"
  },
  tuscan: {
    label: "Tuscan",
    tone: "warm travertine and tumbled stone, terracotta and honed-stone tones, wrought-iron accents, an old-world look",
    prompt: "warm travertine and tumbled stone veneer, arched detailing, a terracotta " +
      "or honed-granite counter, wrought-iron accents, cypress and lavender planting, " +
      "warm amber lighting"
  },
  rustic: {
    label: "Rustic",
    tone: "rough-face stacked stone, heavy timber, weathered steel accents, a natural lodge-like look",
    prompt: "rough-face stacked stone, heavy timber posts and a cedar-clad bar, " +
      "a thick slab counter with a natural edge, weathered steel accents, " +
      "native shrubs and boulders, warm lantern-style lighting"
  },
  coastal: {
    label: "Coastal",
    tone: "light, bright surfaces in white and pale grey, teak accents, a relaxed beach-house look",
    prompt: "light shiplap or board-and-batten cladding, white and pale-grey stucco, " +
      "a bright quartz counter, teak accents, ornamental grasses and succulents, " +
      "soft cool-white lighting"
  },
  desert: {
    label: "Desert",
    tone: "sand and adobe tones, flagstone and decomposed granite, corten steel accents, a southwestern look",
    prompt: "sand and adobe-toned stucco, flagstone and decomposed-granite hardscape, " +
      "a concrete counter, corten steel accents, agave, yucca and barrel cactus, " +
      "low warm uplighting on the plantings"
  },
  traditional: {
    label: "Traditional",
    tone: "brick or ashlar stone, bronze accents, classic proportions, a formal timeless look",
    prompt: "brick or ashlar stone veneer, a raised bar with a granite counter, " +
      "bronze accents, trimmed hedges and seasonal colour, classic coach-style lighting"
  }
};

export const STYLE_KEYS = Object.keys(STYLES);

/**
 * What the homeowner is actually asking for. Picked BEFORE they describe
 * anything, and it decides what the model may add. Without it a request for a
 * paver patio came back with a grill, a pool and a sofa set, because the one
 * prompt always said "outdoor kitchen". `add` is the whole allowance;
 * `forbid` names the things a model most often volunteers for that type.
 *
 * Only "kitchen" and "backyard" may add lighting and planting. `replacesGround`
 * lets the new surface cover existing patio or lawn where the type is about
 * the ground itself.
 */
export const PROJECT_TYPES = {
  patio: {
    label: "Patio / pavers", replacesGround: true,
    blurb: "A new paver patio or walkway",
    add: [
      "a new paver patio (and a paver walkway if the photo shows one is needed), " +
        "laid over the bare ground, lawn or old surface in the area that fits, with " +
        "a clean edge restraint, in a believable pattern at realistic scale"
    ],
    forbid: "No outdoor kitchen, grill, fire pit, fireplace, pool, spa, pergola, " +
      "patio cover, furniture, umbrellas, planters, new plants or new lighting."
  },
  concrete: {
    label: "Concrete", replacesGround: true,
    blurb: "A new concrete patio, pad or walkway",
    add: [
      "a new poured concrete patio, pad or walkway in the area that fits, with " +
        "realistic control joints and edges, in the finish the style suggests"
    ],
    forbid: "No pavers, outdoor kitchen, grill, fire pit, fireplace, pool, spa, " +
      "pergola, patio cover, furniture, umbrellas, planters, new plants or new lighting."
  },
  kitchen: {
    label: "Outdoor kitchen", kitchenStyle: true,
    blurb: "A built-in island or BBQ kitchen",
    add: [
      "a built-in outdoor kitchen island, appropriate in scale to the real space",
      "hardscape immediately around it where it is needed to make the island sit correctly",
      "outdoor lighting consistent with the existing light in the photo",
      "planting that suits the style, in the beds that already exist"
    ],
    forbid: "No fire pit, fireplace, pool, spa, pergola, patio cover, dining " +
      "sets, sofas or other furniture beyond the bar seating that belongs to the island."
  },
  firepit: {
    label: "Fire pit",
    blurb: "A fire pit with a gathering area",
    add: [
      "one fire pit, appropriate in scale to the real space, with a small " +
        "gathering surface immediately around it only where it is needed to seat it correctly"
    ],
    forbid: "No outdoor kitchen, grill, fireplace, pool, spa, pergola, patio cover, " +
      "chairs, sofas, tables, umbrellas, planters, new plants or new lighting."
  },
  fireplace: {
    label: "Fireplace",
    blurb: "An outdoor fireplace",
    add: [
      "one outdoor fireplace with a chimney, clad in the style's materials, " +
        "appropriate in scale to the real space, with a hearth immediately in front of it"
    ],
    forbid: "No outdoor kitchen, grill, fire pit, pool, spa, pergola, patio cover, " +
      "chairs, sofas, tables, umbrellas, planters, new plants or new lighting."
  },
  cover: {
    label: "Patio cover",
    blurb: "A patio cover or pergola",
    add: [
      "one patio cover (solid roof or open lattice, as the style suggests) over the " +
        "existing patio or the area beside the house where it fits, with posts that " +
        "land on the ground believably and a roofline that ties into the house"
    ],
    forbid: "No outdoor kitchen, grill, fire pit, fireplace, pool, spa, furniture, " +
      "umbrellas, ceiling fans, planters, new plants or new surfaces."
  },
  backyard: {
    label: "Full backyard", kitchenStyle: true,
    blurb: "A complete backyard makeover",
    add: [
      "a new patio surface, an outdoor kitchen island and a seating area, " +
        "appropriate in scale to the real space",
      "a fire feature or covered area only if the space clearly has room for it",
      "outdoor lighting consistent with the existing light in the photo",
      "planting that suits the style, in the beds that already exist"
    ],
    forbid: "No pool, spa, play equipment, sheds or fences beyond what the photo already shows."
  }
};

export const PROJECT_TYPE_KEYS = Object.keys(PROJECT_TYPES);

/** An old client that sends no type gets what it always got. */
export const DEFAULT_PROJECT_TYPE = "kitchen";

/** Printed under every render and on every PDF the feature produces. */
export const DISCLAIMER =
  "AI concept image — the built project will differ. Sizes and pricing come from " +
  "the designer and the site walk.";

/** Default branding. A white-label host overrides these per request. */
export const DEFAULT_BRAND = {
  id: "eaglebuilt",
  name: "EagleBuilt AI",
  watermark: "Concept – eb.ai",
  designerUrl: "/design/app/"
};

/* ───────────────────────── prompt ───────────────────────── */

/**
 * The prompt is the product. Two things matter more than the style words:
 *
 * 1. The photo must survive. A model told only "add an outdoor kitchen" will
 *    happily re-stage the house, move the fence and change the time of day,
 *    and the result stops being *their* yard — which is the only reason this
 *    beats a stock gallery. The constraints are stated first, positively and
 *    then negatively, because a single phrasing gets ignored often enough to
 *    matter at three renders a visit.
 * 2. It must read as a concept, not a promise. No dimensions, no brand names
 *    on appliances, nothing that could be waved at a contractor as a drawing.
 */
export function buildPrompt(styleKey, description, variation, typeKey, materials) {
  const style = STYLES[styleKey] || STYLES.modern;
  const type = PROJECT_TYPES[typeKey] || PROJECT_TYPES[DEFAULT_PROJECT_TYPE];
  const notes = String(description || "").trim().slice(0, 600);

  const angles = [
    "Keep the composition exactly as shot.",
    "Keep the composition exactly as shot. Favour a layout that runs along the " +
      "longer edge of the usable yard.",
    "Keep the composition exactly as shot. Favour a more compact layout that " +
      "leaves more open lawn or patio."
  ];

  /* Only the kitchen keeps the style's counter-and-appliance fragment; every
     other type gets the style's materials and mood alone, so "Modern" on a
     fire pit job cannot bring a quartz counter and stainless appliances. */
  const styleLine = type.kitchenStyle ? style.prompt : style.tone;

  return [
    "You are rendering a photorealistic design concept into a photograph of a " +
      "real residential backyard.",
    "",
    "PROJECT TYPE: " + type.label + ". Add only the items listed under ADD. " +
      "Everything else in the photograph stays exactly as it is.",
    "",
    "UNCHANGED — reproduce these exactly as they appear in the source photo:",
    "- the house, its walls, windows, doors, roofline and paint colour",
    "- every fence, wall and property boundary",
    type.replacesGround
      ? "- any existing pool, decking, structures and furniture, exactly as shown"
      : "- any existing patio, decking, pool or concrete, including its shape and finish",
    "- all existing trees and large shrubs, in the same positions",
    "- the camera position, angle, focal length and framing",
    "- the time of day, weather, sun direction and every shadow cast by existing objects",
    "",
    "ADD — and change nothing else:",
    type.add.map(function (line) { return "- " + line; }).join("\n"),
    "",
    "DO NOT ADD anything that is not listed above. " + type.forbid,
    "",
    "STYLE: " + style.label + " — " + styleLine + ".",
    "",
    materialsBlock(materials, false),
    materialsBlock(materials, false) ? "" : null,
    angles[(variation - 1) % angles.length],
    "",
    notes ? "The homeowner asked for: " + notes : "",
    notes ? "Apply that only where it falls within the ADD list above; ignore any " +
      "part of it that asks for something else." : "",
    "",
    "Do not add people, pets or vehicles. Do not add visible brand names, logos " +
      "or text of any kind. Do not add dimensions, labels or callouts. Do not " +
      "widen, crop, straighten or re-light the photograph. If the yard in the " +
      "photo is too small for part of what was asked for, build the part that " +
      "fits rather than enlarging the yard.",
    "Return one photorealistic image."
  ].filter(function (line) { return line !== null && line !== undefined; }).join("\n");
}

/* ───────────────────────── small helpers ───────────────────────── */

function json(obj, status) {
  return new Response(JSON.stringify(obj), {
    status: status || 200,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}

function clean(v, max) {
  return String(v == null ? "" : v).replace(/[\r\n\t]+/g, " ").trim().slice(0, max);
}

/** base64 for bytes. Chunked: spreading a 2MB array into String.fromCharCode
 *  blows the argument limit and throws RangeError on exactly the large photos
 *  this feature exists to handle. */
export function bytesToBase64(bytes) {
  let out = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    out += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
  }
  return btoa(out);
}

export function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Opaque, URL-safe, unguessable. Photo ids are the only thing standing
 *  between one visitor's yard and another's, so they come from the CSPRNG. */
export function newId() {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return Array.from(b).map(function (x) { return x.toString(16).padStart(2, "0"); }).join("");
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf))
    .map(function (x) { return x.toString(16).padStart(2, "0"); }).join("");
}

/** UTC day. The quota is "per day" and a worker runs in many time zones at
 *  once, so the day has to be one both ends agree on. */
export function dayKey(now) {
  return new Date(now == null ? Date.now() : now).toISOString().slice(0, 10);
}

export function quotaKey(day, kind, value) {
  return "quota:" + day + ":" + kind + ":" + value;
}

/**
 * The CRM source line for a claim. Every Snap lead you have today was made
 * before the studio existed, so the unbranded form has to keep producing the
 * exact string it always did — a suffix on EagleBuilt's own leads would split
 * the history in two and break any saved filter built on it.
 */
export function snapSource(brand) {
  const id = clean(brand && brand.id, 40);
  return (!id || id === DEFAULT_BRAND.id)
    ? "Snap Your Backyard"
    : "Snap Your Backyard (" + id + ")";
}

function brandFrom(d) {
  const given = d && typeof d === "object" ? d : {};
  return {
    id: clean(given.id, 40) || DEFAULT_BRAND.id,
    name: clean(given.name, 80) || DEFAULT_BRAND.name,
    watermark: clean(given.watermark, 60) || DEFAULT_BRAND.watermark,
    designerUrl: clean(given.designerUrl, 200) || DEFAULT_BRAND.designerUrl
  };
}

/* ───────────────────────── signed links ───────────────────────── */

/**
 * The bucket is private, so every image the browser shows comes back through
 * the worker. A signature rather than a session cookie, because the designer
 * hand-off opens a second page and an emailed link has to work from a phone
 * that never saw the first one.
 */
export async function signPhoto(env, key, expires) {
  const secret = String(env && env.SNAP_SIGNING_KEY || "").trim();
  if (!secret) return "";
  const mac = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const sig = await crypto.subtle.sign(
    "HMAC", mac, new TextEncoder().encode(key + "|" + expires)
  );
  return bytesToBase64(new Uint8Array(sig))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function photoUrl(env, key, now) {
  const expires = (now == null ? Date.now() : now) + LINK_TTL_MS;
  const sig = await signPhoto(env, key, expires);
  return "/api/snap/photo?k=" + encodeURIComponent(key) +
    "&e=" + expires + "&s=" + encodeURIComponent(sig);
}

/** Constant-time compare. A byte-at-a-time early return on a signature check
 *  leaks the prefix, and these links are handed to the public. */
function sameSig(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/* ───────────────────────── quota and cost ───────────────────────── */

/**
 * Reads the day's counters without incrementing. Used to tell the page how
 * many renders are left before it offers the button.
 */
export async function remaining(env, deviceId, email, now) {
  const kv = env && env.SNAP;
  if (!kv) return FREE_RENDERS_PER_DAY;
  const day = dayKey(now);
  const keys = [];
  if (deviceId) keys.push(quotaKey(day, "dev", deviceId));
  if (email) keys.push(quotaKey(day, "email", await sha256Hex(email.toLowerCase())));
  if (!keys.length) return FREE_RENDERS_PER_DAY;
  const counts = await Promise.all(keys.map(function (k) { return kv.get(k); }));
  const used = counts.reduce(function (hi, v) {
    return Math.max(hi, Number(v || 0) || 0);
  }, 0);
  return Math.max(0, FREE_RENDERS_PER_DAY - used);
}

/**
 * Counts one render against both the device and the email.
 *
 * KV is eventually consistent and cannot do read-modify-write safely, so two
 * requests racing can each read 2 and each write 3, letting a fourth render
 * through. That is accepted here: the ceiling is a cost guard on a free tool,
 * not a licence check, and the per-IP Durable Object bucket already stops the
 * burst case. Tightening it would mean a second Durable Object per device.
 */
async function spend(env, deviceId, email, now) {
  const kv = env && env.SNAP;
  if (!kv) return;
  const day = dayKey(now);
  const ttl = 60 * 60 * 48;      // two days, so the key outlives the UTC day
  const bump = async function (key) {
    const n = (Number(await kv.get(key)) || 0) + 1;
    await kv.put(key, String(n), { expirationTtl: ttl });
  };
  const jobs = [];
  if (deviceId) jobs.push(bump(quotaKey(day, "dev", deviceId)));
  if (email) jobs.push(bump(quotaKey(day, "email", await sha256Hex(email.toLowerCase()))));
  await Promise.all(jobs);
}

/**
 * One line per render, to KV and to the log stream.
 *
 * The price is a var rather than a constant on purpose: model pricing moves,
 * and a number hard-coded here would quietly become a lie in the only report
 * anyone would trust. Unset means the line still records the image count and
 * the latency, with cost null — a missing cost is obvious, a wrong one is not.
 *
 * It is per SIZE, not one number, because the two passes are priced
 * differently and conflating them would misreport both. A visit renders three
 * 1K previews; only a claim adds three 2K originals, which cost half as much
 * again each. Set both in [vars] in wrangler.toml from Google's published
 * output-image prices.
 *
 * Those prices are for the output image alone. The input side — the
 * visitor's photo plus the prompt, roughly 1,620 tokens at $0.50/1M — adds
 * about $0.0008 a call, near enough 1%, and is not counted here. The figure
 * logged is therefore a slight underestimate rather than a blend nobody can
 * check against a price list.
 */
export function renderCost(env, images, size) {
  const vars = { "1K": "SNAP_COST_1K_USD", "2K": "SNAP_COST_2K_USD" };
  const name = vars[size] || vars["1K"];
  const per = Number(String((env && env[name]) || "").trim());
  if (!isFinite(per) || per <= 0) return null;
  return Math.round(per * images * 1e6) / 1e6;
}

async function logCost(env, entry) {
  const line = Object.assign({ at: new Date().toISOString() }, entry);
  console.log("snap.cost " + JSON.stringify(line));
  const kv = env && env.SNAP;
  if (!kv) return;
  try {
    await kv.put("cost:" + line.at + ":" + (line.session || newId()), JSON.stringify(line), {
      expirationTtl: 60 * 60 * 24 * 400       // a little over a year, for tax
    });
  } catch (err) {
    console.log("snap: cost log failed " + (err && err.message));
  }
}

/* ───────────────────────── Gemini ───────────────────────── */

/**
 * One image. Called VARIATIONS times in parallel.
 *
 * Returns { ok, bytes, mime } or { ok:false, error, status }. It never throws:
 * three renders go out together and one upstream hiccup should cost the
 * visitor one concept, not the whole page.
 */
async function renderOne(env, photoB64, photoMime, styleKey, description, variation, size, typeKey, promptOverride) {
  const key = String(env && env.GEMINI_API_KEY || "").trim();
  if (!key) return { ok: false, error: "not configured", status: 503 };

  const model = clean(env && env.SNAP_MODEL, 60) || SNAP_MODEL_DEFAULT;
  const url = GEMINI_HOST + "/v1beta/models/" + encodeURIComponent(model) + ":generateContent";

  const body = {
    contents: [{
      role: "user",
      parts: [
        { text: promptOverride || buildPrompt(styleKey, description, variation, typeKey) },
        { inline_data: { mime_type: photoMime || "image/jpeg", data: photoB64 } }
      ]
    }],
    generationConfig: {
      responseModalities: ["TEXT", "IMAGE"],
      /* No aspectRatio: omitting it keeps the source framing, and the whole
         promise of the feature is that the photo comes back the same shape. */
      imageConfig: { imageSize: size || "1K" }
    }
  };

  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(90000)
    });
    if (!r.ok) {
      let detail = "";
      try { detail = (await r.text()).slice(0, 300); } catch (e) {}
      /* detail travels with the result, not only to console: the console
         line is gone in a day, while the cost-log entry in KV is what
         anyone actually reads a week later when asking why a render
         failed. It is already key-redacted and capped at 300 chars. */
      const safe = detail.replace(key, "***");
      console.log("snap: gemini " + r.status + " " + safe);
      return { ok: false, error: safe || "render failed", status: r.status };
    }
    const data = await r.json();
    const parts = (((data.candidates || [])[0] || {}).content || {}).parts || [];
    const img = parts.find(function (p) { return p && p.inlineData && p.inlineData.data; });
    if (!img) {
      /* A refusal comes back as text with no image part. Surfacing the text
         would leak prompt wording to the page, so it is logged, not returned. */
      const said = parts.map(function (p) { return p && p.text; }).filter(Boolean).join(" ").slice(0, 200);
      console.log("snap: no image in response " + JSON.stringify(said));
      return { ok: false, error: "no image", status: 502 };
    }
    return {
      ok: true,
      bytes: base64ToBytes(img.inlineData.data),
      mime: img.inlineData.mimeType || "image/jpeg"
    };
  } catch (err) {
    console.log("snap: gemini threw " + (err && err.message));
    return { ok: false, error: "render failed", status: 502 };
  }
}

/* ───────────────────────── routes ───────────────────────── */

/**
 * POST /api/snap/render
 * multipart: photo=<File>, style, description, deviceId, brand(JSON)
 *
 * Stores the source photo, renders three concepts, stores them, and returns
 * signed links. Nothing here needs an email: the renders are the hook, and
 * the gate comes after the visitor has seen something worth having.
 */
export async function snapRender(request, env, ctx, limited) {
  const started = Date.now();

  if (await limited(request, env, "snapRender")) {
    return json({ ok: false, error: "Too many renders from this connection. Try again shortly." }, 429);
  }
  if (!String(env && env.GEMINI_API_KEY || "").trim()) {
    return json({ ok: false, error: "Backyard renders aren't switched on yet." }, 503);
  }

  let form;
  try { form = await request.formData(); }
  catch (e) { return json({ ok: false, error: "bad request" }, 400); }

  const photo = form.get("photo");
  if (!photo || typeof photo === "string") return json({ ok: false, error: "No photo was attached." }, 400);
  if (photo.size > MAX_PHOTO_BYTES) {
    return json({ ok: false, error: "That photo is too large. Try again and it will be resized." }, 413);
  }
  if (!photo.size) return json({ ok: false, error: "That photo was empty." }, 400);

  const styleKey = STYLE_KEYS.includes(String(form.get("style"))) ? String(form.get("style")) : "modern";
  const typeKey = PROJECT_TYPE_KEYS.includes(String(form.get("type"))) ? String(form.get("type")) : DEFAULT_PROJECT_TYPE;
  /* Optional, and only ever used to count. The page does not require it, so
     the per-email ceiling bites for whoever supplies one (it is also what the
     claim step collects); the device ceiling is what holds for the rest. */
  const emailRaw = clean(form.get("email"), 254).toLowerCase();
  const email = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(emailRaw) ? emailRaw : "";
  const description = clean(form.get("description"), 600);
  /* Picked materials are checked against the catalogs and against what this
     project type may show; anything else is dropped, never trusted. */
  const materials = cleanMaterials(typeKey, safeJson(form.get("materials")));
  const deviceId = clean(form.get("deviceId"), 64).replace(/[^a-zA-Z0-9_-]/g, "");
  const brand = brandFrom(safeJson(form.get("brand")));

  const left = await remaining(env, deviceId, email, started);
  if (left <= 0) {
    return json({
      ok: false, error: "quota",
      message: "That's " + FREE_RENDERS_PER_DAY + " concept sets today. More tomorrow — " +
        "or send these over and we'll draw the real thing."
    }, 429);
  }

  const bucket = env && env.SNAP_PHOTOS;
  if (!bucket) {
    console.log("snap: SNAP_PHOTOS R2 binding is missing");
    return json({ ok: false, error: "Backyard renders aren't switched on yet." }, 503);
  }

  const session = newId();
  const base = UNCLAIMED_PREFIX + "/" + session;
  const photoBytes = new Uint8Array(await photo.arrayBuffer());
  const photoMime = photo.type && photo.type.startsWith("image/") ? photo.type : "image/jpeg";
  const photoB64 = bytesToBase64(photoBytes);

  await bucket.put(base + "/source.jpg", photoBytes, {
    httpMetadata: { contentType: photoMime },
    customMetadata: { style: styleKey, createdAt: new Date(started).toISOString() }
  });

  const results = await Promise.all(
    Array.from({ length: VARIATIONS }, function (_, i) {
      return renderOne(env, photoB64, photoMime, styleKey, description, i + 1, "1K", typeKey,
        buildPrompt(styleKey, description, i + 1, typeKey, materials));
    })
  );

  const renders = [];
  for (let i = 0; i < results.length; i++) {
    const r = results[i];
    if (!r.ok) continue;
    const key = base + "/v" + (i + 1) + ".jpg";
    await bucket.put(key, r.bytes, { httpMetadata: { contentType: r.mime } });
    renders.push({ n: i + 1, key: key, url: await photoUrl(env, key, started) });
  }

  const ok = renders.length;

  /* Why the failures are recorded rather than swallowed: the visitor gets a
     deliberately vague "try a photo from further back", because the real
     reason is usually about the model or the key and is no use to them. That
     left nobody able to tell a bad photo from an expired key, a wrong model
     id or a quota wall — every one of them looked identical from outside,
     and the first live call failed in a second flat with nothing to go on.
     The upstream status and message are small, bounded, and contain no
     credential: the key travels in a request header, never in a response. */
  const failures = results.filter(function (r) { return !r.ok; });
  const firstFail = failures.length ? {
    status: failures[0].status || null,
    error: String(failures[0].error || "").slice(0, 300)
  } : null;
  if (firstFail) {
    console.error("snap render failed " + JSON.stringify({
      failed: failures.length, of: VARIATIONS,
      model: clean(env && env.SNAP_MODEL, 60) || SNAP_MODEL_DEFAULT,
      status: firstFail.status, error: firstFail.error
    }));
  }

  await later(ctx, Promise.all([
    spend(env, deviceId, email, started),
    logCost(env, {
      session: session, kind: "render", model: clean(env && env.SNAP_MODEL, 60) || SNAP_MODEL_DEFAULT,
      size: "1K", requested: VARIATIONS, produced: ok, style: styleKey, type: typeKey,
      brand: brand.id, usd: renderCost(env, ok, "1K"), ms: Date.now() - started,
      fail: firstFail
    }),
    env.SNAP ? env.SNAP.put("session:" + session, JSON.stringify({
      session: session, style: styleKey, type: typeKey, materials: materials, description: description, brand: brand,
      deviceId: deviceId, createdAt: new Date(started).toISOString(),
      renders: renders.map(function (r) { return r.key; }), revisions: [], claimed: false
    }), { expirationTtl: 60 * 60 * 24 * (UNCLAIMED_DAYS + 1) }) : Promise.resolve()
  ]));

  if (!ok) {
    return json({ ok: false, error: "We couldn't render that one. Try a photo taken from further back." }, 502);
  }

  return json({
    ok: true,
    session: session,
    style: styleKey,
    type: typeKey,
    disclaimer: DISCLAIMER,
    watermark: brand.watermark,
    renders: renders.map(function (r) { return { n: r.n, url: r.url }; }),
    remaining: Math.max(0, left - 1),
    concept: true
  }, 200);
}

/* ───────────────────────── edits ───────────────────────── */

/**
 * Edits are priced and counted differently from a design on purpose. A design
 * is three images; an edit is one. So the daily edit allowance defaults to the
 * image count of a day's free designs (3 designs x 3 images = 9 edits) and a
 * visitor who uses it all roughly doubles the worst-case cost of their day
 * rather than tripling it. It is a var so John can move it without a deploy
 * of code: SNAP_EDITS_PER_DAY.
 */
export const EDITS_PER_DAY_DEFAULT = VARIATIONS * FREE_RENDERS_PER_DAY;
export const EDIT_MAX_CHARS = 300;

export function editsPerDay(env) {
  const n = Number(env && env.SNAP_EDITS_PER_DAY);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : EDITS_PER_DAY_DEFAULT;
}

/**
 * The edit prompt carries the same fence as the first render. Without it an
 * edit is the easiest way round the project type: "add a pool" on a patio job
 * would simply work. "Remove" is spelled out because a model asked to take
 * something out will often repaint the whole scene around the gap.
 */
export function buildEditPrompt(typeKey, instruction, materials) {
  const type = PROJECT_TYPES[typeKey] || PROJECT_TYPES[DEFAULT_PROJECT_TYPE];
  const what = String(instruction || "").trim().slice(0, EDIT_MAX_CHARS);
  return [
    "You are editing a photorealistic design concept image of a real residential backyard.",
    "Make exactly ONE change, as the homeowner described it: " + what,
    "",
    "PROJECT TYPE: " + type.label + ". The only new things this project may contain are:",
    type.add.map(function (line) { return "- " + line; }).join("\n"),
    "NOT PERMITTED to appear: anything outside that list. " + type.forbid,
    "If the request asks for something that is not permitted, do not add it; " +
      "make only the part of the request that is allowed, or return the image unchanged.",
    "If the request is to remove something, remove only that thing and fill the " +
      "space with what would naturally be there (ground, lawn, wall), matching the " +
      "surrounding photograph.",
    "",
    materialsBlock(materials, true),
    materialsBlock(materials, true) ? "" : null,
    "EVERYTHING ELSE stays exactly as it is in the image you were given: the house, " +
      "fences, trees, ground, every other part of the design, the lighting, shadows, " +
      "camera position, angle and framing.",
    "Do not add people, pets or vehicles. Do not add visible brand names, logos, text, " +
      "dimensions, labels or callouts. Do not widen, crop or re-light the image.",
    "Return one photorealistic image."
  ].join("\n");
}

async function editUsed(env, deviceId, email, now) {
  const kv = env && env.SNAP;
  if (!kv) return 0;
  const day = dayKey(now);
  const keys = [];
  if (deviceId) keys.push(quotaKey(day, "edev", deviceId));
  if (email) keys.push(quotaKey(day, "eemail", await sha256Hex(email.toLowerCase())));
  if (!keys.length) return 0;
  const counts = await Promise.all(keys.map(function (k) { return kv.get(k); }));
  return counts.reduce(function (hi, v) { return Math.max(hi, Number(v || 0) || 0); }, 0);
}

export async function editsRemaining(env, deviceId, email, now) {
  return Math.max(0, editsPerDay(env) - await editUsed(env, deviceId, email, now));
}

async function spendEdit(env, deviceId, email, now) {
  const kv = env && env.SNAP;
  if (!kv) return;
  const day = dayKey(now);
  const bump = async function (key) {
    const n = (Number(await kv.get(key)) || 0) + 1;
    await kv.put(key, String(n), { expirationTtl: 60 * 60 * 48 });
  };
  const jobs = [];
  if (deviceId) jobs.push(bump(quotaKey(day, "edev", deviceId)));
  if (email) jobs.push(bump(quotaKey(day, "eemail", await sha256Hex(email.toLowerCase()))));
  await Promise.all(jobs);
}

/** Reads an object, and if it is gone from unclaimed/ tries claimed/, which
 *  is where a claim moves it before the 30-day rule can delete the original. */
async function getImage(bucket, key) {
  let obj = await bucket.get(key);
  if (!obj && key.startsWith(UNCLAIMED_PREFIX + "/")) {
    obj = await bucket.get(key.replace(UNCLAIMED_PREFIX + "/", CLAIMED_PREFIX + "/"));
  }
  return obj;
}

/** Every version of a design, oldest first, with fresh signed links. */
async function versionList(env, rec, now) {
  const out = [];
  for (let i = 0; i < (rec.renders || []).length; i++) {
    const key = rec.renders[i];
    const id = key.split("/").pop().replace(/\.jpg$/, "");
    out.push({
      id: id, parent: null, instruction: "", label: "Concept " + id.replace(/^v/, ""),
      url: await photoUrl(env, key, now)
    });
  }
  const revs = rec.revisions || [];
  for (let i = 0; i < revs.length; i++) {
    out.push({
      id: revs[i].id, parent: revs[i].parent, instruction: revs[i].instruction,
      label: "Edit " + (i + 1), url: await photoUrl(env, revs[i].key, now)
    });
  }
  return out;
}

/**
 * POST /api/snap/edit  { session, from, instruction, deviceId, email? }
 *
 * One sentence in, one new version out. `from` is any earlier version id
 * (v1..v3 or an edit), so stepping back and editing from there branches the
 * history instead of overwriting it. The session id is the capability, as it
 * is for /claim: 128 random bits that only the visitor holds.
 */
export async function snapEdit(request, env, ctx, limited) {
  const started = Date.now();
  if (await limited(request, env, "snapEdit")) {
    return json({ ok: false, error: "Too many edits from this connection. Try again shortly." }, 429);
  }
  if (!String(env && env.GEMINI_API_KEY || "").trim()) {
    return json({ ok: false, error: "Backyard renders aren't switched on yet." }, 503);
  }
  let d;
  try { d = await request.json(); } catch (e) { return json({ ok: false, error: "bad request" }, 400); }

  const instruction = clean(d.instruction, EDIT_MAX_CHARS);
  if (instruction.length < 3) {
    return json({ ok: false, field: "instruction", error: "Say what to change, in a few words." }, 400);
  }
  const session = clean(d.session, 64).replace(/[^a-f0-9]/g, "");
  const deviceId = clean(d.deviceId, 64).replace(/[^a-zA-Z0-9_-]/g, "");
  const emailRaw = clean(d.email, 254).toLowerCase();
  const email = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(emailRaw) ? emailRaw : "";

  const kv = env && env.SNAP;
  const bucket = env && env.SNAP_PHOTOS;
  if (!session || !kv || !bucket) return json({ ok: false, error: "That design has expired. Start a new one." }, 400);
  let rec;
  try { rec = JSON.parse(await kv.get("session:" + session) || "null"); } catch (e) { rec = null; }
  if (!rec) return json({ ok: false, error: "That design has expired. Start a new one." }, 400);

  const left = await editsRemaining(env, deviceId, email, started);
  if (left <= 0) {
    return json({
      ok: false, error: "quota",
      message: "That's " + editsPerDay(env) + " edits today. More tomorrow — " +
        "or send this over and we'll refine it with you."
    }, 429);
  }

  const versions = await versionList(env, rec, started);
  const fromId = clean(d.from, 40).replace(/[^a-z0-9]/g, "");
  const parent = versions.find(function (v) { return v.id === fromId; });
  if (!parent) return json({ ok: false, error: "Pick which version to edit." }, 400);
  const parentKey = (rec.renders || []).concat((rec.revisions || []).map(function (r) { return r.key; }))
    .find(function (k) { return k.split("/").pop().replace(/\.jpg$/, "") === parent.id; });
  const obj = parentKey ? await getImage(bucket, parentKey) : null;
  if (!obj) return json({ ok: false, error: "That version is no longer available." }, 404);

  const bytes = new Uint8Array(await obj.arrayBuffer());
  const mime = (obj.httpMetadata && obj.httpMetadata.contentType) || "image/jpeg";
  const typeKey = PROJECT_TYPE_KEYS.includes(rec.type) ? rec.type : DEFAULT_PROJECT_TYPE;

  const r = await renderOne(env, bytesToBase64(bytes), mime, rec.style, "", 1, "1K", typeKey,
    buildEditPrompt(typeKey, instruction, rec.materials));
  const model = clean(env && env.SNAP_MODEL, 60) || SNAP_MODEL_DEFAULT;

  if (!r.ok) {
    await later(ctx, logCost(env, {
      session: session, kind: "edit", model: model, size: "1K", requested: 1, produced: 0,
      style: rec.style, type: typeKey, brand: (rec.brand && rec.brand.id) || DEFAULT_BRAND.id,
      usd: renderCost(env, 0, "1K"), ms: Date.now() - started,
      fail: { status: r.status || null, error: String(r.error || "").slice(0, 300) }
    }));
    return json({ ok: false, error: "We couldn't make that change. Try saying it another way." }, 502);
  }

  const id = "e" + newId().slice(0, 8);
  const prefix = rec.claimed ? CLAIMED_PREFIX : UNCLAIMED_PREFIX;
  const key = prefix + "/" + session + "/" + id + ".jpg";
  await bucket.put(key, r.bytes, { httpMetadata: { contentType: r.mime } });

  rec.revisions = (rec.revisions || []).concat([{
    id: id, parent: parent.id, instruction: instruction, key: key,
    createdAt: new Date(started).toISOString()
  }]);
  await later(ctx, Promise.all([
    kv.put("session:" + session, JSON.stringify(rec),
      { expirationTtl: 60 * 60 * 24 * (rec.claimed ? 400 : UNCLAIMED_DAYS + 1) }),
    spendEdit(env, deviceId, email, started),
    logCost(env, {
      session: session, kind: "edit", model: model, size: "1K", requested: 1, produced: 1,
      style: rec.style, type: typeKey, brand: (rec.brand && rec.brand.id) || DEFAULT_BRAND.id,
      usd: renderCost(env, 1, "1K"), ms: Date.now() - started, fail: null
    })
  ]));

  return json({
    ok: true,
    id: id,
    versions: await versionList(env, rec, started),
    editsRemaining: Math.max(0, left - 1),
    disclaimer: DISCLAIMER
  }, 200);
}

/**
 * POST /api/snap/claim  { session, name, email, phone, zip, consent, pick }
 *
 * The gate. Creates the CRM lead on the same route every other lead takes, so
 * the existing auto-reply fires without anything new being wired up, then
 * moves the photos out from under the 30-day delete rule and hands back clean
 * links. A high-res pass is kicked off behind the response — the visitor sees
 * their concepts immediately and the larger files appear when they are ready.
 */
export async function snapClaim(request, env, ctx, limited) {
  if (await limited(request, env, "snapClaim")) {
    return json({ ok: false, error: "Too many submissions. Call (916) 359-9692." }, 429);
  }

  let d;
  try { d = await request.json(); }
  catch (e) { return json({ ok: false, error: "bad request" }, 400); }

  const email = clean(d.email, 254);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) {
    return json({ ok: false, field: "email", error: "That email doesn't look right." }, 400);
  }
  const name = clean(d.name, 200);
  if (!name) return json({ ok: false, field: "name", error: "We need a name to put on it." }, 400);
  const phone = clean(d.phone, 40);
  if (phone.replace(/\D/g, "").length < 10) {
    return json({ ok: false, field: "phone", error: "We need a phone number we can call back." }, 400);
  }
  /* Consent is the record that they agreed to be contacted. It is checked
     server-side because a checkbox the browser can skip is not a record. */
  if (d.consent !== true) {
    return json({ ok: false, field: "consent", error: "Please tick the box so we can contact you." }, 400);
  }

  const kv = env && env.SNAP;
  const bucket = env && env.SNAP_PHOTOS;
  const session = clean(d.session, 64).replace(/[^a-f0-9]/g, "");
  if (!session || !kv || !bucket) return json({ ok: false, error: "That session has expired." }, 400);

  let rec;
  try { rec = JSON.parse(await kv.get("session:" + session) || "null"); } catch (e) { rec = null; }
  if (!rec) return json({ ok: false, error: "That session has expired. Render it once more." }, 400);

  const zip = clean(d.zip, 20);
  const style = (STYLES[rec.style] || STYLES.modern).label;

  /* Copy out from under the lifecycle rule. R2 has no server-side copy in the
     Workers binding, so this is a read and a write; the files are ~1MB and
     there are at most four. */
  const moved = [];
  const revKeys = (rec.revisions || []).map(function (r) { return r.key; });
  for (const key of [rec.renders, revKeys, [UNCLAIMED_PREFIX + "/" + session + "/source.jpg"]].flat()) {
    try {
      const obj = await bucket.get(key);
      if (!obj) continue;
      const dest = key.replace(UNCLAIMED_PREFIX + "/", CLAIMED_PREFIX + "/");
      await bucket.put(dest, obj.body, { httpMetadata: obj.httpMetadata });
      if (!dest.endsWith("source.jpg") && !revKeys.includes(key)) moved.push(dest);
    } catch (err) {
      console.log("snap: claim copy failed " + key + " " + (err && err.message));
    }
  }

  const now = Date.now();
  const links = [];
  for (const key of moved) links.push({ url: await photoUrl(env, key, now) });

  /* The lead goes through the CRM ingest route the same way /api/leads does.
     Done inline rather than behind waitUntil so a rejected lead is visible
     here rather than silently lost — but a CRM outage still must not cost the
     visitor their photos, so a failure is logged and the claim still succeeds. */
  let lead = false;
  const endpoint = String(env && env.CRM_INGEST_URL || "").trim();
  const crmKey = String(env && env.CRM_LEADS_API_KEY || "").trim();
  if (endpoint && crmKey) {
    try {
      const r = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": crmKey },
        body: JSON.stringify({
          email: email, name: name, phone: phone, zip: zip,
          /* The dealer rides in the source, not only in the summary, because
             the source is the column the CRM groups and filters on. A lead
             from the white-label studio reads "Snap Your Backyard (acme-bbq)"
             and sorts next to its siblings; EagleBuilt's own stays unsuffixed
             so the existing rows and any saved view do not shift under it. */
          source: taggedSource(snapSource(rec.brand), zip),
          designSummary: JSON.stringify({
            feature: "Snap Your Backyard",
            style: style,
            projectType: (PROJECT_TYPES[rec.type] || PROJECT_TYPES[DEFAULT_PROJECT_TYPE]).label,
            materials: materialLabels(rec.materials),
            asked: rec.description || "",
            brand: (rec.brand && rec.brand.id) || DEFAULT_BRAND.id,
            concepts: moved.length,
            session: session
          })
        }),
        signal: AbortSignal.timeout(8000)
      });
      lead = r.ok;
      if (!r.ok) console.log("snap: crm rejected " + r.status);
    } catch (err) {
      console.log("snap: crm unreachable " + (err && err.message));
    }
  }

  rec.revisions = (rec.revisions || []).map(function (r) {
    return Object.assign({}, r, { key: r.key.replace(UNCLAIMED_PREFIX + "/", CLAIMED_PREFIX + "/") });
  });
  rec.claimed = true;
  rec.claimedAt = new Date(now).toISOString();
  await later(ctx, Promise.all([
    kv.put("session:" + session, JSON.stringify(rec), { expirationTtl: 60 * 60 * 24 * 400 }),
    highRes(env, ctx, rec, session)
  ]));

  return json({ ok: true, lead: lead, renders: links, highResPending: true }, 200);
}

/**
 * The high-res pass, after the claim. A second render rather than an upscale,
 * because the model produces a better 2K image than any enlargement of its
 * own 1K one — and because it only ever runs for someone who has handed over
 * a phone number, so the extra cost lands on real leads only.
 */
async function highRes(env, ctx, rec, session) {
  const bucket = env && env.SNAP_PHOTOS;
  if (!bucket) return;
  const started = Date.now();
  try {
    const src = await bucket.get(CLAIMED_PREFIX + "/" + session + "/source.jpg");
    if (!src) return;
    const bytes = new Uint8Array(await src.arrayBuffer());
    const b64 = bytesToBase64(bytes);
    const mime = (src.httpMetadata && src.httpMetadata.contentType) || "image/jpeg";
    let made = 0;
    for (let i = 1; i <= VARIATIONS; i++) {
      const r = await renderOne(env, b64, mime, rec.style, rec.description, i, "2K", rec.type,
        buildPrompt(rec.style, rec.description, i, rec.type, rec.materials));
      if (!r.ok) continue;
      await bucket.put(CLAIMED_PREFIX + "/" + session + "/hi" + i + ".jpg", r.bytes, {
        httpMetadata: { contentType: r.mime }
      });
      made++;
    }
    await logCost(env, {
      session: session, kind: "highres", size: "2K",
      requested: VARIATIONS, produced: made,
      usd: renderCost(env, made, "2K"), ms: Date.now() - started
    });
  } catch (err) {
    console.log("snap: high-res failed " + (err && err.message));
  }
}

/**
 * GET /api/snap/photo?k=&e=&s=
 * The only way an image leaves the private bucket.
 */
export async function snapPhoto(env, url) {
  const key = url.searchParams.get("k") || "";
  const exp = Number(url.searchParams.get("e") || 0);
  const sig = url.searchParams.get("s") || "";
  if (!key || !exp || !sig) return new Response("Not found", { status: 404 });
  if (Date.now() > exp) return new Response("Link expired", { status: 410 });
  if (!/^(unclaimed|claimed)\/[a-f0-9]{32}\/[a-z0-9.]+$/.test(key)) {
    return new Response("Not found", { status: 404 });
  }
  const want = await signPhoto(env, key, exp);
  if (!want || !sameSig(want, sig)) return new Response("Not found", { status: 404 });

  const bucket = env && env.SNAP_PHOTOS;
  if (!bucket) return new Response("Not found", { status: 404 });
  /* A claim moves the file from unclaimed/ to claimed/ before the 30-day rule
     can delete it, but the session record keeps listing the old key. */
  let obj = await bucket.get(key);
  if (!obj && key.startsWith(UNCLAIMED_PREFIX + "/")) {
    obj = await bucket.get(key.replace(UNCLAIMED_PREFIX + "/", CLAIMED_PREFIX + "/"));
  }
  if (!obj) return new Response("Not found", { status: 404 });

  return new Response(obj.body, {
    headers: {
      "Content-Type": (obj.httpMetadata && obj.httpMetadata.contentType) || "image/jpeg",
      /* private: it is signed and short-lived, so a shared cache must not keep
         a copy that outlives the signature. */
      "Cache-Control": "private, max-age=3600",
      "X-Robots-Tag": "noindex, nofollow"
    }
  });
}

/**
 * GET /api/snap/config
 * What the page needs before it can offer a render: the styles, the quota left
 * for this device, and whether the feature is switched on at all.
 */
export async function snapConfig(env, url) {
  const deviceId = String(url.searchParams.get("device") || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
  return json({
    ok: true,
    enabled: !!String(env && env.GEMINI_API_KEY || "").trim() && !!(env && env.SNAP_PHOTOS),
    styles: STYLE_KEYS.map(function (k) { return { key: k, label: STYLES[k].label }; }),
    types: PROJECT_TYPE_KEYS.map(function (k) { return { key: k, label: PROJECT_TYPES[k].label, blurb: PROJECT_TYPES[k].blurb }; }),
    disclaimer: DISCLAIMER,
    editsPerDay: editsPerDay(env),
    editsRemaining: await editsRemaining(env, deviceId, "", Date.now()),
    maxEdge: MAX_UPLOAD_EDGE,
    variations: VARIATIONS,
    perDay: FREE_RENDERS_PER_DAY,
    remaining: await remaining(env, deviceId, "", Date.now()),
    retentionDays: UNCLAIMED_DAYS
  }, 200);
}

/** GET /api/snap/materials — what the pickers offer. Public, no prices. */
export async function snapMaterials() {
  const res = json(Object.assign({ ok: true }, materialsCatalog()), 200);
  res.headers.set("Cache-Control", "public, max-age=3600");
  return res;
}

/**
 * POST /api/snap/compose — PHASE 2, NOT IMPLEMENTED.
 *
 * "See my design in my yard": the visitor's photo, plus a 3D snapshot of the
 * island they actually built in the designer, plus product shots of the
 * appliances they picked, composited into the photo so the render is of their
 * design rather than of the style.
 *
 * The hook is here so the page and the designer can both call it and get a
 * documented refusal instead of a 404, and so the shape is settled before
 * anything is built against it. It returns 501 deliberately; the front end
 * treats 501 as "not yet" and keeps the button disabled.
 *
 * Expected body once implemented:
 *   {
 *     session:   string,          // a claimed snap session
 *     snapshot:  string,          // data: URL of the designer's 3D canvas
 *     products: [{ sku, name, imageUrl }],
 *     notes:     string
 *   }
 * Expected response: the same { ok, renders:[{url}] } shape as /render, so the
 * gallery code does not fork.
 */
export async function snapCompose(request, env) {
  return json({
    ok: false,
    error: "not implemented",
    phase: 2,
    message: "Rendering your actual design into your photo is coming next."
  }, 501);
}

function safeJson(v) {
  if (!v || typeof v !== "string") return null;
  try { return JSON.parse(v); } catch (e) { return null; }
}

/**
 * waitUntil when there is one, await when there is not. Tests call these
 * handlers with no execution context, and a bare ctx.waitUntil would throw
 * there — which would turn "the cost line was not logged" into "the render
 * endpoint is broken".
 */
function later(ctx, work) {
  if (ctx && typeof ctx.waitUntil === "function") { ctx.waitUntil(work); return Promise.resolve(); }
  return work;
}

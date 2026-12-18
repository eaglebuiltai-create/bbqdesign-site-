/**
 * Voice layout commands, shared by the eaglebuilt.ai designer and the Talon
 * studio. One copy of the rules for "where things sit": the other side of,
 * left / right of, next to, between, the ends, the corner, swap, another leg.
 *
 * Nothing here draws. A designer hands over its runs as ordered lists
 * (buildLayout), gets back the new order (spatial), and lays it out with its
 * own tools (applyResult). The same file carries the command log, so a
 * command that misfires in either designer comes back in the same format.
 *
 * The studio keeps a copy at app/voice-spatial.js. Edit this one, then copy.
 */

export const VOICE_SPATIAL_BUILD = "spatial-r4 2026-12-17";

/* Spoken word -> piece type. `say` is how a reply names it. Longer phrases are
   listed with their short forms so "side burner" is one mention, not two. */
const TYPES = [
  { type: "grill",   say: "grill",         re: /\b(?:grills?|barbecues?|barbeques?|bbqs?|barbie)\b/g },
  { type: "griddle", say: "griddle",       re: /\b(?:griddles?|flat ?tops?|blackstones?)\b/g },
  { type: "wok",     say: "power burner",  re: /\b(?:power burners?|woks?)\b/g },
  { type: "burner",  say: "side burner",   re: /\b(?:(?:double |single )?side burners?|burners?)\b/g },
  { type: "pizza",   say: "pizza oven",    re: /\b(?:pizza ovens?|pizzas?|ovens?)\b/g },
  { type: "smoker",  say: "smoker",        re: /\b(?:smokers?|pellet grills?|kamados?|green eggs?)\b/g },
  { type: "sink",    say: "sink",          re: /\b(?:sinks?|faucets?)\b/g },
  { type: "ice",     say: "ice maker",     re: /\bice ?makers?\b/g },
  { type: "keg",     say: "kegerator",     re: /\b(?:kegerators?|kegs?|tap towers?)\b/g },
  { type: "fridge",  say: "refrigerator",  re: /\b(?:refrigerators?|fridges?|coolers?|beverage (?:centers?|coolers?|fridges?))\b/g },
  { type: "drawer",  say: "drawers",       re: /\b(?:drawer (?:stacks?|banks?)|drawers?)\b/g },
  { type: "combo",   say: "combo",         re: /\b(?:combos?|door and drawers?)\b/g },
  { type: "door",    say: "access door",   re: /\b(?:access doors?|doors?)\b/g },
  { type: "trash",   say: "trash pullout", re: /\b(?:trash(?: pull ?outs?| drawers?| bins?)?|garbage|rubbish|bins?)\b/g },
  { type: "vent",    say: "vent",          re: /\bvents?\b/g }
];
const SAY = Object.fromEntries(TYPES.map(t => [t.type, t.say]));
/* "the fridge" also means the ice maker or the kegerator when that is the only
   cold box on the island. */
const KIN = { fridge: ["ice", "keg"], ice: ["fridge"], keg: ["fridge"], burner: ["wok"], wok: ["burner"], drawer: ["combo"] };

export function nameOf(piece) {
  return piece ? (SAY[piece.type] || piece.label || "piece") : "piece";
}

const noSuch = name => /s$/.test(name) ? "There are no " + name : "There is no " + name;

function clean(text) {
  let t = " " + String(text || "").toLowerCase().replace(/[’`]/g, "'").replace(/[^a-z0-9'\s-]/g, " ").replace(/-/g, " ").replace(/\s+/g, " ").trim() + " ";
  /* what the microphone writes instead of what was said */
  t = t.replace(/\bdrill\b/g, "grill").replace(/\b(?:sync|synch|zinc)\b/g, "sink")
    .replace(/\b(?:gradle|griddel|grittle|griddled|gridle)\b/g, "griddle")
    /* "swap the griddle and the grill" arrives as "stop the griddle and the grill" */
    .replace(/^ (?:stop|swamp|swab|swat|slap|swop|stuff) (?=.*\b(?:and|in|with|for)\b)/, " swap ")
    .replace(/\b(?:walk|walks|woke|wach)\b/g, "wok")
    /* "the three drawer" is the triple drawer, not three of them */
    .replace(/\b(the|a|an|another|that|this) (?:3|three) drawers?\b/g, "$1 triple drawer").replace(/\b(?:3|three) drawer\b/g, "triple drawer")
    .replace(/\b(the|a|an|another|that|this) (?:2|two) drawers?\b/g, "$1 double drawer").replace(/\b(?:2|two) drawer\b/g, "double drawer").replace(/\b(?:fridgerator|frigerator|refrigerate|refridgerator)\b/g, "refrigerator")
    .replace(/\b(move|slide|shift|put|place|bring) at\b/g, "$1 it")
    .replace(/\b(?:opposite|far|otherside|other) side\b/g, "other side").replace(/\botherside\b/g, "other side")
    .replace(/\bin between\b/g, "between").replace(/\bin the middle of\b/g, "between")
    .replace(/\b(?:along ?side|adjacent to|up against|right next to|right beside|close to)\b/g, "next to")
    .replace(/\bbeside\b/g, "next to").replace(/\bright hand\b/g, "right").replace(/\bleft hand\b/g, "left");
  if (/\b(?:move|slide|shift|put|place|swap|switch)\b/.test(t)) t = t.replace(/\b(?:write|rite)\b/g, "right");
  return t;
}

function allPieces(layout) {
  const out = [];
  (layout.runs || []).forEach(run => (run.pieces || []).forEach((p, i) => out.push({ piece: p, run, i })));
  return out;
}

function find(layout, id) {
  return allPieces(layout).find(x => x.piece.id === id) || null;
}

/* Every piece named in the sentence, in the order it was said. */
function mentions(t, layout) {
  const raw = [];
  for (const def of TYPES) {
    def.re.lastIndex = 0;
    let m;
    while ((m = def.re.exec(t))) raw.push({ at: m.index, end: m.index + m[0].length, type: def.type, word: m[0] });
  }
  const words = new Set();
  allPieces(layout).forEach(x => (x.piece.words || []).forEach(w => { if (w && w.length > 2) words.add(String(w).toLowerCase()); }));
  for (const w of words) {
    const re = new RegExp("\\b" + w.replace(/[^a-z0-9 ]/g, "") + "\\b", "g");
    let m;
    while ((m = re.exec(t))) raw.push({ at: m.index, end: m.index + m[0].length, brand: w, word: m[0] });
  }
  const one = t.match(/\bthe (?:\w+ )?one\b/);
  /* "the fridge one spot over" names the fridge; "the left one" names no type */
  if (one && !raw.some(r => r.type && r.at >= one.index && r.end <= one.index + one[0].length)) raw.push({ at: one.index, end: one.index + one[0].length, any: true, word: one[0] });
  raw.sort((a, b) => a.at - b.at || (b.end - b.at) - (a.end - a.at));
  const out = [];
  for (const r of raw) {
    const last = out[out.length - 1];
    if (last && r.at < last.end) {
      /* "the Blaze grill" is one piece: keep the type and remember the brand */
      if (r.brand && !last.brand) last.brand = r.brand;
      continue;
    }
    if (last && last.brand && !last.type && r.type && r.at - last.end <= 1) { last.type = r.type; last.end = r.end; continue; }
    out.push({ ...r });
  }
  for (const m of out) {
    const before = t.slice(Math.max(0, m.at - 26), m.at);
    const after = t.slice(m.end, m.end + 22);
    const q = before.match(/\b(first|1st|second|2nd|third|3rd|last|other|left|right|middle|end|far)(?: most)? (?:\d+ inch(?:es)? )?$/);
    const inOne = m.any && m.word.match(/\bthe (first|second|third|last|other|left|right|middle|end|far) one\b/);
    if (inOne) m.q = inOne[1];
    else if (q) m.q = q[1];
    const tail = after.match(/^ (?:on|at) the (?:far |very )?(left|right)? ?end\b/);
    if (tail) { m.q = m.q || (tail[1] || "end"); m.tail = tail[0].length; }
    const size = before.match(/\b(\d{2}) inch(?:es)? $/);
    if (size) m.size = size[1];
  }
  return out;
}

function matches(piece, m) {
  if (m.any) return true;
  if (m.brand && !(piece.words || []).some(w => String(w).toLowerCase() === m.brand)) return false;
  if (m.type && piece.type !== m.type) return false;
  if (m.size && !String(piece.label || "").includes(m.size) && String(Math.round(piece.w || 0)) !== m.size) return false;
  return true;
}

function where(layout, x) {
  const n = x.run.pieces.length;
  if (n > 1 && x.i === 0) return "at the left end";
  if (n > 1 && x.i === n - 1) return "at the right end";
  const left = x.run.pieces[x.i - 1];
  if (left) return "right of the " + nameOf(left);
  return "on the " + x.run.name;
}

/* Turn one mention into one piece, or a question when two would do. */
function pick(m, layout, skip, force) {
  let pool = allPieces(layout).filter(x => matches(x.piece, m) && !skip.includes(x.piece.id));
  if (!pool.length && m.type && KIN[m.type]) {
    pool = allPieces(layout).filter(x => KIN[m.type].includes(x.piece.type) && !skip.includes(x.piece.id));
  }
  const label = m.type ? SAY[m.type] : (m.brand || "piece");
  if (!pool.length) return { none: label };
  const q = force || m.q;
  if (q && pool.length > 1) {
    /* "the left one" of two on different legs is the one on the left leg */
    const onRun = pool.filter(x => x.run.key === q || (q === "middle" && x.run.key === "main"));
    if (onRun.length === 1 && new Set(pool.map(x => x.run.key)).size > 1) return { hit: onRun[0] };
    const ord = { first: 0, "1st": 0, second: 1, "2nd": 1, third: 2, "3rd": 2 }[q];
    if (ord != null && pool[ord]) return { hit: pool[ord] };
    if (q === "last" || q === "right" || q === "far") return { hit: pool[pool.length - 1] };
    if (q === "left") return { hit: pool[0] };
    if (q === "end") {
      const ends = pool.filter(x => x.i === 0 || x.i === x.run.pieces.length - 1);
      if (ends.length) return { hit: ends[ends.length - 1] };
    }
    if (q === "middle") return { hit: pool[Math.floor(pool.length / 2)] };
    if (q === "other") {
      const rest = pool.filter(x => x.piece.id !== layout.selected);
      if (rest.length === 1) return { hit: rest[0] };
    }
  }
  if (pool.length === 1) return { hit: pool[0] };
  const sel = pool.find(x => x.piece.id === layout.selected);
  if (sel && !m.any) return { hit: sel };
  if (m.any) return { hit: pool[pool.length - 1] };
  const a = pool[0], b = pool[pool.length - 1];
  const spot = x => a.run !== b.run ? "on the " + x.run.name : where(layout, x);
  return { ask: "Which " + label.replace(/s$/, "") + ": the one " + spot(a) + ", or the one " + spot(b) + "?" };
}

const VERB = /\b(?:move|moved|moving|put|place|slide|shift|scoot|push|bring|take|relocate|set|stick|swap|switch|trade|exchange|flip|goes|go|needs?|wants?|should be)\b/;
const ADDING = /\b(?:add|adding|another|insert|include|install|new|extra)\b/;

/* Which relation the sentence asks for, and where in the sentence it sits. */
function relation(t) {
  const tests = [
    ["swap", /\b(?:swap|switch|trade|exchange|flip)\b/],
    ["other_side_of", /\bother side of\b/],
    ["between", /\bbetween\b/],
    ["left_of", /\b(?:to the |on the |just |immediately )*left(?: side)? of\b/],
    ["right_of", /\b(?:to the |on the |just |immediately )*right(?: side)? of\b/],
    ["next_to", /\bnext to\b/],
    ["to_run", /\b(?:to|on|onto|in|into|over to) (?:the )?(?:(left|right) (?:leg|wing|return|side run)|(other|second|short|return|back) (?:leg|wing|return|counter|run|side)|(main|front|long) (?:run|leg|counter|side|island)|(l)\b|(leg|return|wing)\b)/],
    ["corner", /\b(?:to|in|into|at|by|toward|towards) the (?:(left|right) )?corner\b/],
    /* "move it left", "move it to the left": one place over, not the far end */
    ["step", /\b(?:move|slide|shift|scoot|push|bump|nudge|bring|take) (?:it |that |this |them |the (?:\w+ ){1,3}?)(?:over |back )?(?:(?:1|one|a) (?:spot|space|place|position|slot|over) )?(?:to the |to its |to my )?(left|right)\b(?! (?:of|end|side|leg|wing|corner|hand|most|\d))|^ (?:the |that |this )(?:\w+ ){1,3}?(?:over )?to the (left|right) $/],
    ["end", /\b(?:to|at|on|toward|towards|down to|over to) the (?:(?:far|very) )?(?:(left|right|other|opposite|far) )?end\b|\b(?:all the way|far|very)(?: to the| over to the| over)? (left|right)\b|\bto the (?:far|very) (left|right)\b|\b(?:on|at) the (left|right)(?: side)?\b(?! of)|\bto the (left|right) side\b(?! of)/]
  ];
  for (const [name, re] of tests) {
    const m = t.match(re);
    /* a step's match starts at the verb; the piece named sits inside it */
    if (m) return { name, at: name === "step" ? m.index + m[0].trimEnd().length - (m[1] || m[2]).length : m.index, end: m.index + m[0].length, groups: m.slice(1).filter(Boolean) };
  }
  return null;
}

function tag(layout, id) {
  const all = allPieces(layout);
  const x = all.find(p => p.piece.id === id);
  if (!x) return "";
  const same = all.filter(p => p.piece.type === x.piece.type);
  return x.piece.type + "#" + (same.indexOf(x) + 1);
}

function copyRuns(layout) {
  return layout.runs.map(r => ({ key: r.key, order: r.pieces.map(p => p.id) }));
}
function runOf(runs, id) { return runs.find(r => r.order.includes(id)); }
function lift(runs, id) { const r = runOf(runs, id); r.order.splice(r.order.indexOf(id), 1); return r; }

/**
 * Read one sentence against one layout.
 *   null                       not a layout command; the designer carries on
 *   { ok:true, runs, say, .. } the new order of every run, and what to say
 *   { ok:false, say, ask? }    a question or a refusal; nothing moved
 * `opts.force` answers the question a previous call asked.
 */
export function spatial(text, layout, opts) {
  const o = opts || {};
  const t = clean(text);
  if (!layout || !layout.runs || !allPieces(layout).length) return null;
  const rel = o.force && o.force.relation
    ? Object.assign(relation(t) || { at: t.length, end: t.length, groups: [] }, { name: o.force.relation })
    : relation(t);
  if (!rel) return null;
  if (ADDING.test(t)) return null;
  if (/\bunder(?:neath)?\b|\bbelow\b|\bbeneath\b/.test(t)) return null;
  const said = mentions(t, layout);
  const head = said.filter(m => m.at < rel.at);
  const tail = said.filter(m => m.at >= rel.end);
  const pronoun = /\b(?:it|that|this|them|those)\b/.test(t.slice(0, rel.at));
  if (!VERB.test(t) && !head.length && !pronoun) return null;
  if ((rel.name === "end" || rel.name === "step") && /\b\d+ ?(?:inch|inches|in|foot|feet|ft)\b/.test(t)) return null;   // "move it left 6 inches" is a nudge

  const fail = (say, extra) => Object.assign({ ok: false, say, action: null }, extra || {});
  const asking = (say, force) => fail(say, { ask: { text: String(text), force } });
  const f = o.force || {};
  const used = [];
  const resolve = (m, slot) => {
    const got = pick(m, layout, used, f.slot === slot ? f.q : "");
    if (got.hit) used.push(got.hit.piece.id);
    return got;
  };
  const subjectOf = () => {
    if (head.length) {
      /* "a trash pullout next to the fridge" names something that is not here yet: an add */
      const m = head[0];
      const got = resolve(m, "item");
      if (got.none && /\b(?:a|an|some) (?:\w+ ){0,2}$/.test(t.slice(Math.max(0, m.at - 24), m.at))) return { skip: true };
      return got;
    }
    const id = layout.selected && find(layout, layout.selected) ? layout.selected : (layout.last && find(layout, layout.last) ? layout.last : null);
    if (!id) return { say: "Tap the piece first, or say which one." };
    used.push(id);
    return { hit: find(layout, id) };
  };

  /* swap names both pieces after the verb */
  if (rel.name === "swap") {
    const names = said.filter(m => m.at >= rel.end);
    let A, B;
    if (names.length >= 2) { A = resolve(names[0], "item"); B = resolve(names[1], "ref"); }
    else if (names.length === 1 && /\b(?:it|that|this)\b/.test(t)) {
      const id = layout.selected || layout.last;
      if (!id || !find(layout, id)) return fail("Tap the piece first, or name both: swap the fridge and the sink.");
      used.push(id); A = { hit: find(layout, id) }; B = resolve(names[0], "ref");
    } else return null;
    for (const [got, slot] of [[A, "item"], [B, "ref"]]) {
      if (got.none) return fail(noSuch(got.none) + " in the design.");
      if (got.ask) return asking(got.ask, { slot });
    }
    const runs = copyRuns(layout);
    const a = A.hit.piece.id, b = B.hit.piece.id;
    const ra = runOf(runs, a), rb = runOf(runs, b);
    const ia = ra.order.indexOf(a), ib = rb.order.indexOf(b);
    ra.order[ia] = b; rb.order[ib] = a;
    return { ok: true, runs, moved: [a, b], say: "Swapped the " + nameOf(A.hit.piece) + " and the " + nameOf(B.hit.piece) + ".",
      action: { action: "swap", item: tag(layout, a), reference: tag(layout, b) } };
  }

  /* one run has no other leg: "to the other side" is the other end of it */
  if (rel.name === "to_run" && rel.groups[0] === "other" && layout.runs.length === 1) { rel.name = "end"; rel.groups = ["other"]; }

  const S = subjectOf();
  if (S.skip) return null;
  if (S.say) return fail(S.say);
  if (S.none) return fail(noSuch(S.none) + " in the design.");
  if (S.ask) return asking(S.ask, { slot: "item" });
  const s = S.hit.piece, sName = nameOf(s);
  const be = /s$/.test(sName) ? " are " : " is ";
  const runs = copyRuns(layout);
  const done = (say, action) => ({ ok: true, runs, moved: [s.id], say, action: Object.assign({ action: "move", item: tag(layout, s.id) }, action) });
  const same = say => fail(say, { same: true });

  if (rel.name === "step") {
    const run = runOf(runs, s.id);
    const side = rel.groups[rel.groups.length - 1];
    const i = run.order.indexOf(s.id), j = side === "left" ? i - 1 : i + 1;
    if (j < 0 || j >= run.order.length) return same("The " + sName + be + "already at the " + side + " end. Nothing moved.");
    const other = find(layout, run.order[j]).piece;
    run.order[i] = run.order[j]; run.order[j] = s.id;
    return done("Moved the " + sName + " one place " + side + ", past the " + nameOf(other) + ". Say the " + side + " end to send it all the way.", { relation: "step", side });
  }

  if (rel.name === "end" || rel.name === "corner") {
    const run = runOf(runs, s.id);
    const src = layout.runs.find(r => r.key === run.key);
    const n = run.order.length, i = run.order.indexOf(s.id);
    const near = i < (n - 1) / 2 ? "left" : "right";
    let side = rel.groups[0] || "";
    if (rel.name === "corner") {
      const c = src.corner || "";
      if (!c) return fail(layout.runs.length > 1 ? "The " + src.name + " does not touch a corner." : "A straight island has no corner. Say the left end or the right end.");
      side = side || (c === "start" ? "left" : c === "end" ? "right" : near);
      if ((side === "left" && c === "end") || (side === "right" && c === "start")) return fail("There is no corner at the " + side + " end of the " + src.name + ".");
    } else if (side === "other" || side === "opposite") side = near === "left" ? "right" : "left";
    else if (side === "far") side = near === "left" ? "right" : "left";
    else if (!side) side = near;
    const to = side === "left" ? 0 : n - 1;
    const spot = rel.name === "corner" ? "the corner" : "the " + side + " end";
    if (i === to) return same("The " + sName + be + "already at " + spot + (n === 1 ? ", the only piece on that run" : "") + ". Nothing moved.");
    run.order.splice(i, 1); run.order.splice(to, 0, s.id);
    return done("Moved the " + sName + " to " + spot + ".", { relation: rel.name === "corner" ? "corner" : "end", side });
  }

  if (rel.name === "to_run") {
    const g = rel.groups[0] || "";
    const here = runOf(runs, s.id);
    const legs = layout.runs.filter(r => r.key !== "main");
    let dest = null;
    if (g === "main" || g === "front" || g === "long") dest = layout.runs.find(r => r.key === "main");
    else if (g === "left" || g === "right") dest = layout.runs.find(r => r.key === g);
    else {
      const others = legs.filter(r => r.key !== here.key);
      if (!legs.length) return fail("This island has one run. Pick the L-shape or U-shape first.");
      if (here.key !== "main" && g === "other" && others.length !== 1) dest = layout.runs.find(r => r.key === "main");
      else if (others.length === 1) dest = others[0];
      else if (!others.length) dest = layout.runs.find(r => r.key === (g === "other" || g === "second" ? "main" : here.key));
      else if (f.q === "left" || f.q === "right") dest = layout.runs.find(r => r.key === f.q);
      else return asking("Which leg, the left or the right?", { relation: "to_run" });
    }
    if (!dest && (f.q === "left" || f.q === "right")) dest = layout.runs.find(r => r.key === f.q);
    if (!dest) return fail("There is no " + (g || "other") + " leg on this island.");
    if (dest.key === here.key) return same("The " + sName + be + "already on the " + dest.name + ". Nothing moved.");
    lift(runs, s.id);
    runs.find(r => r.key === dest.key).order.push(s.id);
    return done("Moved the " + sName + " to the " + dest.name + ".", { relation: "to_run", run: dest.key });
  }

  /* everything left is placed against a reference piece */
  if (!tail.length) return fail("Next to which piece? Try: move the " + sName + " to the other side of the grill.");
  const R = resolve(tail[0], "ref");
  if (R.none) return fail(noSuch(R.none) + " in the design to put it beside.");
  if (R.ask) return asking(R.ask, { slot: "ref" });
  const r = R.hit.piece, rName = nameOf(r);

  if (rel.name === "between") {
    if (tail.length < 2) return fail("Between the " + rName + " and what?");
    const R2 = resolve(tail[tail.length - 1], "ref2");
    if (R2.none) return fail(noSuch(R2.none) + " in the design to put it between.");
    if (R2.ask) return asking(R2.ask, { slot: "ref2" });
    const r2 = R2.hit.piece;
    const run = runOf(runs, r.id);
    if (run !== runOf(runs, r2.id)) return fail("The " + rName + " and the " + nameOf(r2) + " are on different runs, so nothing can go between them.");
    const i = run.order.indexOf(s.id), a = run.order.indexOf(r.id), b = run.order.indexOf(r2.id);
    if (i > Math.min(a, b) && i < Math.max(a, b)) return same("The " + sName + be + "already between the " + rName + " and the " + nameOf(r2) + ". Nothing moved.");
    lift(runs, s.id);
    const left = Math.min(run.order.indexOf(r.id), run.order.indexOf(r2.id));
    run.order.splice(left + 1, 0, s.id);
    return done("Put the " + sName + " between the " + rName + " and the " + nameOf(r2) + ".", { relation: "between", reference: tag(layout, r.id), reference2: tag(layout, r2.id) });
  }

  const from = runOf(runs, s.id), dest = runOf(runs, r.id);
  const sameRun = from === dest;
  const wasLeft = sameRun && from.order.indexOf(s.id) < from.order.indexOf(r.id);
  const gap = sameRun ? Math.abs(from.order.indexOf(s.id) - from.order.indexOf(r.id)) : 99;
  let side = "";
  if (rel.name === "left_of") side = "left";
  else if (rel.name === "right_of") side = "right";
  else if (f.relation && !f.slot && (f.q === "left" || f.q === "right")) side = f.q;
  else if (rel.name === "other_side_of") {
    if (!sameRun) return asking("The " + sName + " is on the " + layout.runs.find(x => x.key === from.key).name + ". Left or right of the " + rName + "?", { relation: "other_side_of" });
    side = wasLeft ? "right" : "left";
  } else {
    if (gap === 1) return same("The " + sName + be + "already next to the " + rName + ". Nothing moved.");
    if (!sameRun) return asking("Left or right of the " + rName + "?", { relation: "next_to" });
    side = wasLeft ? "left" : "right";
  }
  if (sameRun && gap === 1 && ((side === "left" && wasLeft) || (side === "right" && !wasLeft))) {
    return same("The " + sName + be + "already " + side + " of the " + rName + ". Nothing moved.");
  }
  lift(runs, s.id);
  const at = dest.order.indexOf(r.id);
  dest.order.splice(side === "left" ? at : at + 1, 0, s.id);
  return done("Moved the " + sName + " to the " + side + " of the " + rName + ".",
    { relation: rel.name, reference: tag(layout, r.id), side });
}

/**
 * "Add a refrigerator between the grill and the side burner": an add that also
 * says where. Returns the two halves, { what, where }, or null. The designer
 * adds `what` with its own rules, then hands "move it " + where to spatial().
 */
export function addWhere(text) {
  const t = clean(text);
  const rel = relation(t);
  if (!rel || rel.name === "swap") return null;
  const head = t.slice(0, rel.at), rest = t.slice(rel.at);
  if (!ADDING.test(head) && !/\b(?:put|place|set|stick|drop|give me|i want|i need|we need|let s have)\b.*\b(?:a|an|another|one|some)\b/.test(head)) return null;
  const names = TYPES.some(d => { d.re.lastIndex = 0; return d.re.test(head); });
  if (!names) return null;
  return { what: head.trim(), where: rest.trim(), relation: rel.name };
}

/**
 * Which one piece a sentence points at, for "remove the left grill", "delete
 * that", "remove the last piece", "remove the LTE". Returns { id, name },
 * { say } when it has to ask for a tap, or null to leave it to the designer's
 * own rules (counts, "all", pieces fitted under a grill).
 * `opts.loose` settles a tie on the right-hand one instead of giving up.
 */
export function target(text, layout, opts) {
  const o = opts || {};
  const t = clean(text);
  if (!layout || !layout.runs) return null;
  const all = allPieces(layout);
  if (!all.length) return null;
  if (/\b(?:both|all|every|everything|each)\b/.test(t) || /\b[2-9]\b(?! ?(?:inch|inches|in|burner|foot|feet|ft)\b)/.test(t)) return null;
  const out = x => ({ id: x.piece.id, name: nameOf(x.piece) });
  for (const m of mentions(t, layout)) {
    const side = t.slice(m.end, m.end + 30).match(/^ (?:unit |piece |one )?(?:on|at|to) the (?:far |very )?(left|right)(?: end| side)?\b/);
    if (side && !m.q) m.q = side[1];
    const got = pick(m, layout, [], "");
    if (got.hit) return out(got.hit);
    if (got.ask && o.loose) {
      const pool = all.filter(x => matches(x.piece, m));
      if (pool.length) return out(pool[pool.length - 1]);
    }
    /* a model name two pieces share: say which two, do not guess */
    if (got.ask && !m.type) {
      const pool = all.filter(x => matches(x.piece, m));
      return { say: "Two pieces are " + String(m.word).toUpperCase() + ": the " + nameOf(pool[0].piece) + " and the " + nameOf(pool[pool.length - 1].piece) + ". Say which one." };
    }
    if (got.ask) return null;
  }
  const sel = layout.selected != null ? find(layout, layout.selected) : null;
  const main = layout.runs.find(r => r.key === "main") || layout.runs[0];
  const onMain = all.filter(x => x.run === main);
  const noun = "(?:piece|unit|thing|item|one|appliance)";
  if (new RegExp("\\b(?:last|latest|newest|most recent) (?:\\w+ )?" + noun + "\\b|\\b(?:one|thing|piece) (?:i|you|we) (?:just )?added\\b").test(t)) {
    return sel ? out(sel) : onMain.length ? out(onMain[onMain.length - 1]) : null;
  }
  const pos = t.match(new RegExp("\\b(first|left|right|end)(?: most)? " + noun + "\\b")) || t.match(new RegExp("\\b" + noun + " (?:on|at) the (?:far |very )?(left|right|end)\\b"));
  if (pos && onMain.length) return out(pos[1] === "first" || pos[1] === "left" ? onMain[0] : onMain[onMain.length - 1]);
  if (/\b(?:that|it|this|the selected|the highlighted)\b/.test(t)) return sel ? out(sel) : { say: "Tap the piece first, or say which one." };
  return null;
}

/* A short answer to the question just asked: "the left one", "right", "the
   one at the end", "second". Null when the reply is a new command instead. */
export function answer(text, pending, layout) {
  if (!pending || !pending.text) return null;
  const t = clean(text);
  if (t.trim().split(" ").length > 7 || VERB.test(t)) return null;
  const m = t.match(/\b(first|1st|second|2nd|third|3rd|last|other|left|right|middle|end|far|main)\b/);
  if (!m) return null;
  if (m[1] === "main") m[1] = "middle";
  return spatial(pending.text, layout, { force: Object.assign({}, pending.force, { q: m[1] }) });
}

/* ---- undo, redo, "that's wrong" ----------------------------------------- */

export function intent(text) {
  const t = clean(text);
  if (/\b(?:that s|that is|that was|thats|it s|this is) (?:wrong|not right|incorrect|not what i (?:said|meant|asked|wanted))\b|\bundo that\b|\bno that s wrong\b|^ (?:wrong|no wrong|not that) $/.test(t.replace(/'/g, " ").replace(/\s+/g, " "))) return "flag";
  if (/\b(?:redo|do it again|put it back again)\b/.test(t)) return "redo";
  if (/\b(?:undo|go back|revert|take that back|put it back|put that back|bring (?:it|that|them) back|restore (?:it|that))\b/.test(t)) return "undo";
  return "";
}

/* ---- the designer side: runs in, new order out --------------------------- */

/**
 * `app` is the designer's own tool belt, the same names in both designers:
 *   S, runs(), mainRow(), stripRunOf(m), editRun(run, fn), stripAdd(i, k),
 *   stripRemove(m), isGapPiece(m), padRuns(), fit(), refresh(),
 *   itemOf(m) -> { type, label, words } or null for a piece voice leaves alone
 */
const PLAIN = /^(?:inch|inches|gas|natural|propane|built|with|and|for|the|single|double|triple|side|series|stainless|steel|unit|units|center|centre|ctr|plus|their|base|tall|drop|appliance|access|storage|outdoor|pro)$/;
/* The words of a model name that pick it out: "LTE", "Prelude", "Aurora". */
function labelWords(label) {
  return String(label || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(w =>
    w.length > 2 && !/^\d/.test(w) && !PLAIN.test(w) && !TYPES.some(d => { d.re.lastIndex = 0; return d.re.test(" " + w + " "); }));
}

export function buildLayout(app) {
  const R = app.runs().filter(r => r.mods && r.mods.length);
  const row = app.mainRow();
  const main = (row && row.length && app.stripRunOf(row[0])) || R[0];
  if (!main) return { runs: [], selected: null };
  const mainMods = new Set(main.mods);
  const xs = main.mods.map(m => m.x);
  const cx = (Math.min.apply(null, xs) + Math.max.apply(null, xs)) / 2;
  const my = main.mods[0].y;
  const pieces = run => run.mods.filter(m => !app.isGapPiece(m)).map(m => {
    const it = app.itemOf(m);
    return it ? { id: m.id, type: it.type, label: it.label || "", words: (it.words || []).concat(labelWords(it.label)), w: it.w || 0, under: it.under || "" } : null;
  }).filter(Boolean);
  const out = [{ key: "main", name: "main run", corner: "", pieces: pieces(main), mods: main.mods.slice() }];
  let extra = 0;
  R.forEach(run => {
    if (run.mods.some(m => mainMods.has(m))) return;
    let key, name, corner = "";
    if (!run.horiz) {
      key = run.mods[0].x < cx ? "left" : "right";
      name = key + " leg";
      const first = run.mods[0], last = run.mods[run.mods.length - 1];
      corner = Math.abs(first.y - my) <= Math.abs(last.y - my) ? "start" : "end";
      if (out.some(r => r.key === key)) { key = key + (++extra); name = "far " + name; }
    } else { key = "run" + (++extra); name = "back run"; }
    out.push({ key, name, corner, pieces: pieces(run), mods: run.mods.slice() });
  });
  const hasLeft = out.some(r => r.key === "left"), hasRight = out.some(r => r.key === "right");
  out[0].corner = hasLeft && hasRight ? "both" : hasLeft ? "start" : hasRight ? "end" : "";
  return { runs: out, selected: app.S.sel == null ? null : app.S.sel };
}

/* Lay out the order spatial() returned. Pieces that changed run are taken out
   and added to the new one; then each run is put in order. */
export function applyResult(app, layout, result) {
  if (!result || !result.ok) return false;
  const byId = id => app.S.mods.find(m => m.id === id);
  const renamed = {};
  const refind = src => app.runs().find(r => r.mods.some(m => src.mods.includes(m)));
  const moving = [];
  result.runs.forEach(want => {
    const src = layout.runs.find(r => r.key === want.key);
    const had = src.pieces.map(p => p.id);
    want.order.forEach(id => { if (!had.includes(id)) moving.push({ id, to: src }); });
  });
  const lifted = moving.map(mv => {
    const m = byId(mv.id);
    const keep = { id: mv.id, to: mv.to, k: m.k, u: m.u, cw: m.cw };
    app.stripRemove(m);
    return keep;
  });
  lifted.forEach(mv => {
    const R = app.runs();
    const idx = R.findIndex(r => r.mods.some(m => mv.to.mods.includes(m)));
    if (idx < 0) return;
    const n = app.stripAdd(idx, mv.k);
    if (!n) return;
    if (mv.u) n.u = mv.u;
    if (mv.cw) n.cw = mv.cw;
    renamed[mv.id] = n.id;
    mv.to.mods.push(n);
  });
  result.runs.forEach(want => {
    const src = layout.runs.find(r => r.key === want.key);
    const run = refind(src);
    if (!run) return;
    const order = want.order.map(id => byId(renamed[id] != null ? renamed[id] : id)).filter(Boolean);
    const listed = new Set(order);
    const now = run.mods.filter(m => listed.has(m));
    if (now.length === order.length && now.every((m, i) => m === order[i])) return;
    app.editRun(run, list => {
      list.filter(m => app.isGapPiece(m)).forEach(m => app.S.mods.splice(app.S.mods.indexOf(m), 1));
      let n = 0;
      const next = list.filter(m => !app.isGapPiece(m)).map(m => listed.has(m) ? order[n++] : m);
      list.splice(0, list.length, ...next);
      list.forEach(m => { delete m.npL; delete m.npR; });
    });
  });
  app.padRuns(); app.fit();
  const first = result.moved && result.moved[0];
  if (first != null) app.S.sel = renamed[first] != null ? renamed[first] : first;
  app.refresh();
  return true;
}

/* ---- the command log ----------------------------------------------------- */

export function layoutLine(layout) {
  if (!layout || !layout.runs) return "";
  return layout.runs.map(r => r.name + ": " + (r.pieces.length ? r.pieces.map(nameOf).join(" | ") : "empty")).join(" ; ");
}

/* Compact, replayable copy of a layout: what a test case starts from. */
export function layoutCase(layout) {
  if (!layout || !layout.runs) return null;
  return { runs: layout.runs.map(r => ({ key: r.key, corner: r.corner || "", pieces: r.pieces.map(p => p.type + (p.under ? "+" + p.under : "")) })), selected: (() => {
    const hit = layout.selected != null && find(layout, layout.selected);
    return hit ? tag(layout, layout.selected) : "";
  })() };
}

/* Rebuild a layout from layoutCase(), for tests and for replaying a log. */
export function layoutFrom(c) {
  let n = 0;
  const names = { main: "main run", left: "left leg", right: "right leg" };
  const runs = (c.runs || []).map(r => ({ key: r.key, name: names[r.key] || "back run", corner: r.corner || "",
    pieces: (r.pieces || []).map(p => { const [type, under] = String(typeof p === "string" ? p : p.type).split("+"); return { id: ++n, type, under: under || "", label: (p && p.label) || "", words: (p && p.words) || [] }; }) }));
  const layout = { runs, selected: null };
  if (c.selected) {
    const [type, nth] = String(c.selected).split("#");
    const hit = allPieces(layout).filter(x => x.piece.type === type)[(Number(nth) || 1) - 1];
    if (hit) layout.selected = hit.piece.id;
  }
  return layout;
}

/* The order of a result, as type names, for comparing with what was expected. */
export function orderOf(layout, result) {
  const type = id => (find(layout, id) || { piece: {} }).piece.type;
  return Object.fromEntries(result.runs.map(r => [r.key, r.order.map(type)]));
}

/* No names, emails or phone numbers go in the log. A sentence carrying one is
   not logged at all rather than trimmed. */
export function scrub(text) {
  const s = String(text || "").replace(/\s+/g, " ").trim().slice(0, 240);
  if (/[\w.+-]+@[\w-]+\.[a-z]{2,}/i.test(s)) return "";
  if (/(?:\d[\s().-]*){7,}/.test(s)) return "";
  if (/\b(?:my name is|i am called|call me at|my (?:number|email|address) is)\b/i.test(s)) return "";
  return s;
}

const UNSURE = /^(?:two pieces are|which|what should|next to which|between the|tap the piece|left or right|there (?:is|are) no|i could not|i am not sure|that one tripped|no command|sorry|a straight island has no|i cannot|i did not|this island has|the .* (?:does not|are on different|cannot)|that is already)/i;

/* status: done (design changed) | same (understood, nothing to do) |
           ask (a question or a refusal) | none (no command found) */
export function makeEntry(e) {
  const heard = scrub(e.heard);
  if (!heard) return null;
  const did = String(e.did || "").replace(/<[^>]+>/g, "").replace(/&[a-z]+;/g, "'").replace(/\s+/g, " ").trim().slice(0, 240);
  const status = !did ? "none" : e.changed ? "done" : (UNSURE.test(did) || /\?\s*$/.test(did)) ? "ask" : "same";
  return {
    t: e.t || new Date().toISOString(),
    site: String(e.site || "").toLowerCase().replace(/[^a-z0-9.:\/-]/g, "").slice(0, 60),
    source: e.source === "typed" ? "typed" : "voice",
    heard, did, status,
    action: e.action || null,
    before: e.before || null,
    after: e.after || null,
    flagged: false
  };
}

export function failed(entry) {
  return !!entry && (entry.flagged || entry.status === "none" || entry.status === "ask");
}

/* Mark the newest command as wrong. Returns it, or null if the log is empty. */
export function flagLast(list) {
  const last = list && list.length ? list[list.length - 1] : null;
  if (last) last.flagged = true;
  return last;
}

const line = c => !c ? "(not recorded)" : c.runs.map(r => r.key + ": " + (r.pieces.length ? r.pieces.join(" | ") : "empty")).join(" ; ") + (c.selected ? "   [selected " + c.selected + "]" : "");

/* The text file John sends back. Readable first; the CASE line under each
   entry is the same thing as data, ready to become a permanent test. */
export function exportText(list, opts) {
  const o = opts || {};
  const rows = (list || []).filter(e => !o.failedOnly || failed(e));
  const head = [
    (o.failedOnly ? "Failed voice commands" : "Voice command log") + " — " + rows.length + " of " + (list || []).length,
    "Build: " + VOICE_SPATIAL_BUILD + (o.build ? " / " + o.build : ""),
    "Exported: " + new Date().toISOString(),
    ""
  ];
  const body = rows.map((e, i) => [
    (i + 1) + ". " + (e.flagged ? "[FLAGGED WRONG] " : e.status === "none" ? "[NOT UNDERSTOOD] " : e.status === "ask" ? "[ASKED / REFUSED] " : "") + e.t + "  " + e.site + "  " + e.source,
    "   Heard:  " + e.heard,
    "   Did:    " + (e.did || "nothing, no command found"),
    "   Action: " + (e.action ? JSON.stringify(e.action) : "(designer's own rules)"),
    "   Before: " + line(e.before),
    "   After:  " + line(e.after),
    "   Should have: ",
    "   CASE " + JSON.stringify({ say: e.heard, start: e.before, got: e.after }),
    ""
  ].join("\n"));
  return head.concat(body).join("\n");
}

/* Voice layout commands. Every row is: a starting layout, the words, and the
   layout that should come out. A command that misfires in the field is added
   to voice-cases.json from the exported log and stays here for good. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { addWhere, target, spatial, answer, intent, layoutFrom, orderOf, makeEntry, flagLast, failed, exportText, scrub, layoutCase, buildLayout, applyResult } from "../site/assets/voice-spatial.js";

const STRAIGHT = { runs: [{ key: "main", pieces: ["grill", "fridge", "sink"] }] };
const LONG = { runs: [{ key: "main", pieces: ["drawer", "grill", "fridge", "sink", "drawer"] }] };
const ELL = { runs: [{ key: "main", corner: "end", pieces: ["grill", "fridge", "drawer", "sink"] }, { key: "right", corner: "start", pieces: ["pizza"] }] };
const YU = { runs: [{ key: "main", corner: "both", pieces: ["grill", "fridge", "sink"] }, { key: "left", corner: "start", pieces: ["pizza", "burner"] }, { key: "right", corner: "start", pieces: ["trash"] }] };

/* [layout, words, expected order per run | "ask" | "same" | "no" | null] */
const CASES = [
  // other side of — straight, L, U
  [STRAIGHT, "move the refrigerator to the other side of the grill", { main: ["fridge", "grill", "sink"] }],
  [STRAIGHT, "Move the fridge to the other side of the BBQ.", { main: ["fridge", "grill", "sink"] }],
  [STRAIGHT, "put the cooler on the opposite side of the barbecue", { main: ["fridge", "grill", "sink"] }],
  [STRAIGHT, "move the sink to the other side of the grill", { main: ["sink", "grill", "fridge"] }],
  [STRAIGHT, "move the grill to the other side of the sink", { main: ["fridge", "sink", "grill"] }],
  [STRAIGHT, "the fridge goes on the other side of the grill", { main: ["fridge", "grill", "sink"] }],
  [STRAIGHT, "move the refrigerator to the otherside of the drill", { main: ["fridge", "grill", "sink"] }],
  [ELL, "move the refrigerator to the other side of the grill", { main: ["fridge", "grill", "drawer", "sink"], right: ["pizza"] }],
  [ELL, "move the pizza oven to the other side of the grill", "ask"],
  [YU, "move the refrigerator to the other side of the grill", { main: ["fridge", "grill", "sink"], left: ["pizza", "burner"], right: ["trash"] }],
  [YU, "move the side burner to the other side of the pizza oven", { main: ["grill", "fridge", "sink"], left: ["burner", "pizza"], right: ["trash"] }],
  // left / right of
  [STRAIGHT, "put the sink right of the grill", { main: ["grill", "sink", "fridge"] }],
  [STRAIGHT, "put the sink to the left of the grill", { main: ["sink", "grill", "fridge"] }],
  [STRAIGHT, "move the fridge to the right of the grill", "same"],
  [STRAIGHT, "move the sink to the write of the grill", { main: ["grill", "sink", "fridge"] }],
  [ELL, "put the pizza oven left of the grill", { main: ["pizza", "grill", "fridge", "drawer", "sink"], right: [] }],
  [YU, "move the trash to the right of the sink", { main: ["grill", "fridge", "sink", "trash"], left: ["pizza", "burner"], right: [] }],
  // next to / beside
  [STRAIGHT, "move the sink next to the grill", { main: ["grill", "sink", "fridge"] }],
  [STRAIGHT, "put the fridge beside the grill", "same"],
  [LONG, "put the sink beside the grill", { main: ["drawer", "grill", "sink", "fridge", "drawer"] }],
  [ELL, "move the pizza oven next to the sink", "ask"],
  [STRAIGHT, "put a trash pullout next to the fridge", null],
  [STRAIGHT, "add a griddle to the left of the grill", null],
  // between
  [STRAIGHT, "put the sink between the grill and the fridge", { main: ["grill", "sink", "fridge"] }],
  [STRAIGHT, "put the fridge between the grill and the sink", "same"],
  [ELL, "put the pizza oven between the grill and the fridge", { main: ["grill", "pizza", "fridge", "drawer", "sink"], right: [] }],
  [ELL, "put the drawers in between the grill and the refrigerator", { main: ["grill", "drawer", "fridge", "sink"], right: ["pizza"] }],
  [YU, "put the sink between the grill and the pizza oven", "no"],
  // ends and corners
  [STRAIGHT, "move the fridge to the end", { main: ["grill", "sink", "fridge"] }],
  [STRAIGHT, "move the fridge to the far left", { main: ["fridge", "grill", "sink"] }],
  [STRAIGHT, "move the grill all the way to the right", { main: ["fridge", "sink", "grill"] }],
  [STRAIGHT, "put the sink on the left", { main: ["sink", "grill", "fridge"] }],
  [STRAIGHT, "move the grill to the other end", { main: ["fridge", "sink", "grill"] }],
  [STRAIGHT, "move the sink to the right end", "same"],
  [STRAIGHT, "move the fridge to the corner", "no"],
  [ELL, "move the fridge to the corner", { main: ["grill", "drawer", "sink", "fridge"], right: ["pizza"] }],
  [YU, "move the grill to the corner", "same"],
  [YU, "move the grill to the right corner", { main: ["fridge", "sink", "grill"], left: ["pizza", "burner"], right: ["trash"] }],
  [STRAIGHT, "move the grill left 6 inches", null],
  [STRAIGHT, "slide the grill over a foot", null],
  // swap
  [STRAIGHT, "swap the fridge and the sink", { main: ["grill", "sink", "fridge"] }],
  [STRAIGHT, "switch the grill with the refrigerator", { main: ["fridge", "grill", "sink"] }],
  [ELL, "swap the pizza oven and the drawers", { main: ["grill", "fridge", "pizza", "sink"], right: ["drawer"] }],
  [YU, "swap the trash and the side burner", { main: ["grill", "fridge", "sink"], left: ["pizza", "trash"], right: ["burner"] }],
  [STRAIGHT, "swap the fridge and the pizza oven", "no"],
  // another leg
  [ELL, "move the fridge to the right leg", { main: ["grill", "drawer", "sink"], right: ["pizza", "fridge"] }],
  [ELL, "move the pizza oven to the main run", { main: ["grill", "fridge", "drawer", "sink", "pizza"], right: [] }],
  [ELL, "move the sink to the L", { main: ["grill", "fridge", "drawer"], right: ["pizza", "sink"] }],
  [ELL, "put the drawers on the return", { main: ["grill", "fridge", "sink"], right: ["pizza", "drawer"] }],
  [YU, "move the sink to the left leg", { main: ["grill", "fridge"], left: ["pizza", "burner", "sink"], right: ["trash"] }],
  [YU, "move the sink to the other leg", "ask"],
  [ELL, "move the pizza oven to the leg", "same"],
  [ELL, "move the pizza oven to the other leg", { main: ["grill", "fridge", "drawer", "sink", "pizza"], right: [] }],
  [STRAIGHT, "move the sink to the left leg", "no"],
  [ELL, "move the drawers to the back counter", { main: ["grill", "fridge", "sink"], right: ["pizza", "drawer"] }],
  // which one: position words, and a question when two would do
  [LONG, "move the second drawer to the left of the grill", { main: ["drawer", "drawer", "grill", "fridge", "sink"] }],
  [LONG, "move the first drawer to the left of the grill", "same"],
  [LONG, "move the last drawer to the left of the fridge", { main: ["drawer", "grill", "drawer", "fridge", "sink"] }],
  [LONG, "move the drawer on the end to the other side of the sink", { main: ["drawer", "grill", "fridge", "drawer", "sink"] }],
  [LONG, "move the first drawer to the other side of the grill", { main: ["grill", "drawer", "fridge", "sink", "drawer"] }],
  [LONG, "move the drawer to the other side of the grill", "ask"],
  [LONG, "move the sink to the left of the drawer", "ask"],
  [STRAIGHT, "move the pizza oven to the other side of the grill", "no"],
  [STRAIGHT, "move it to the other side of the grill", "no"],
  // things that are not layout commands at all
  [STRAIGHT, "add a sink", null],
  [STRAIGHT, "make it 12 feet long", null],
  [STRAIGHT, "add a combo under the grill", null],
  [STRAIGHT, "show me 3d", null]
];

const run = (start, say) => { const layout = layoutFrom(start); return { layout, got: spatial(say, layout) }; };
function check(got, layout, expect, label) {
  if (expect === null) return assert.equal(got, null, label + ": should be left to the designer");
  assert.ok(got, label + ": not recognised");
  if (expect === "ask") return assert.ok(!got.ok && got.ask, label + ": expected a question, got " + got.say);
  if (expect === "same") return assert.ok(!got.ok && got.same, label + ": expected nothing to move, got " + got.say);
  if (expect === "no") return assert.ok(!got.ok && !got.ask && !got.same, label + ": expected a refusal, got " + got.say);
  assert.ok(got.ok, label + ": " + got.say);
  assert.deepEqual(orderOf(layout, got), expect, label + ": " + got.say);
}

test("voice layout commands: " + CASES.length + " cases", () => {
  CASES.forEach(([start, say, expect], i) => {
    const { layout, got } = run(start, say);
    check(got, layout, expect, "#" + (i + 1) + " \"" + say + "\"");
  });
});

test("commands from the field log all pass", () => {
  const cases = JSON.parse(fs.readFileSync(new URL("./voice-cases.json", import.meta.url), "utf8"));
  assert.ok(cases.length >= 1);
  const tagOf = (layout, id) => { const all = layout.runs.flatMap(r => r.pieces); const p = all.find(x => x.id === id); return p.type + "#" + (all.filter(x => x.type === p.type).indexOf(p) + 1); };
  cases.forEach(c => {
    const what = "\"" + c.say + "\"";
    if (c.kind === "target") {
      const layout = layoutFrom(c.start);
      const got = target(c.say, layout, { loose: !!c.loose });
      assert.equal(got && got.id != null ? tagOf(layout, got.id) : null, c.expect, what);
    } else if (c.kind === "add") {
      /* an add that says where: the designer adds the piece at the end and
         selects it, then the place half is an ordinary move */
      const aw = addWhere(c.say);
      assert.ok(aw, what + " is an add with a place");
      assert.equal(spatial(c.say, layoutFrom(c.start)), null, what + " must not be read as a move");
      const start = JSON.parse(JSON.stringify(c.start));
      start.runs[0].pieces.push(c.adds);
      start.selected = c.adds + "#" + start.runs[0].pieces.filter(p => p === c.adds).length;
      const { layout, got } = run(start, "move it " + aw.where);
      check(got, layout, c.expect, what);
    } else { const { layout, got } = run(c.start, c.say); check(got, layout, c.expect, what); }
  });
});

test("the selected piece is 'it', and the reply says what moved", () => {
  const layout = layoutFrom({ ...STRAIGHT, selected: "fridge#1" });
  const got = spatial("move it to the other side of the grill", layout);
  assert.deepEqual(orderOf(layout, got), { main: ["fridge", "grill", "sink"] });
  assert.equal(got.say, "Moved the refrigerator to the left of the grill.");
  assert.deepEqual(got.action, { action: "move", item: "fridge#1", relation: "other_side_of", reference: "grill#1", side: "left" });
});

test("a question is answered by the next few words", () => {
  const layout = layoutFrom(LONG);
  const q = spatial("move the drawer to the other side of the grill", layout);
  assert.match(q.say, /^Which drawer: the one at the left end, or the one at the right end\?$/);
  const a = answer("the one at the left end", q.ask, layout);
  assert.deepEqual(orderOf(layout, a), { main: ["grill", "drawer", "fridge", "sink", "drawer"] });
  const b = answer("the last one", q.ask, layout);
  assert.deepEqual(orderOf(layout, b), { main: ["drawer", "drawer", "grill", "fridge", "sink"] });
  assert.equal(answer("add a sink", q.ask, layout), null);
  const doors = layoutFrom({ runs: [{ key: "main", corner: "both", pieces: ["grill"] }, { key: "left", corner: "start", pieces: ["sink", "door"] }, { key: "right", corner: "start", pieces: ["fridge", "door"] }] });
  const which = spatial("move the sink to the other side of the access door", doors);
  assert.equal(which.say, "Which access door: the one on the left leg, or the one on the right leg?");
  assert.deepEqual(orderOf(doors, answer("the left one", which.ask, doors)).left, ["door", "sink"]);
  /* the door on the other leg: a second question, which side of it */
  assert.match(answer("the one on the right leg", which.ask, doors).say, /Left or right of the access door\?$/);
  const yu = layoutFrom(YU);
  const leg = spatial("move the sink to the other leg", yu);
  assert.deepEqual(orderOf(yu, answer("the left", leg.ask, yu)).left, ["pizza", "burner", "sink"]);
  const ell = layoutFrom(ELL);
  const side = spatial("move the pizza oven next to the sink", ell);
  assert.deepEqual(orderOf(ell, answer("left", side.ask, ell)), { main: ["grill", "fridge", "drawer", "pizza", "sink"], right: [] });
});

test("a brand names a piece", () => {
  const layout = layoutFrom({ runs: [{ key: "main", pieces: [{ type: "grill", words: ["blaze"] }, "fridge", { type: "grill", words: ["lynx"] }] }] });
  const got = spatial("move the fridge to the other side of the Lynx", layout);
  assert.deepEqual(got.runs[0].order, [1, 3, 2]);
  assert.ok(spatial("move the fridge to the other side of the grill", layout).ask);
});

test("the ice maker answers to 'the fridge' when it is the only cold box", () => {
  const layout = layoutFrom({ runs: [{ key: "main", pieces: ["grill", "ice", "sink"] }] });
  assert.deepEqual(orderOf(layout, spatial("move the fridge to the other side of the grill", layout)), { main: ["ice", "grill", "sink"] });
});

test("undo, redo and that's wrong", () => {
  for (const s of ["undo", "go back", "put it back", "no, go back"]) assert.equal(intent(s), "undo", s);
  for (const s of ["that's wrong", "That is wrong.", "undo that", "no that's wrong", "that's not what I said", "wrong"]) assert.equal(intent(s), "flag", s);
  assert.equal(intent("redo"), "redo");
  assert.equal(intent("move the fridge to the wrong side"), "");
});

test("the log: every command, flagged ones exported, no personal details", () => {
  const layout = layoutFrom(STRAIGHT);
  const log = [];
  log.push(makeEntry({ heard: "move the fridge to the end", did: "Moved the refrigerator to the right end.", changed: true, site: "eaglebuilt.ai", before: layoutCase(layout), after: layoutCase(layout) }));
  log.push(makeEntry({ heard: "make it purple", did: "", changed: false, site: "studio.eaglebuilt.ai/acme-bbq" }));
  log.push(makeEntry({ heard: "move the fridge to the corner", did: "A straight island has no corner. Say the left end or the right end.", changed: false, site: "eaglebuilt.ai" }));
  assert.deepEqual(log.map(e => e.status), ["done", "none", "ask"]);
  assert.deepEqual(log.map(failed), [false, true, true]);
  flagLast(log.slice(0, 1));
  assert.ok(failed(log[0]));
  const text = exportText(log, { failedOnly: true });
  assert.match(text, /Failed voice commands — 3 of 3/);
  assert.match(text, /\[FLAGGED WRONG\]/);
  assert.match(text, /CASE \{"say":"move the fridge to the end","start":\{"runs":\[\{"key":"main","corner":"","pieces":\["grill","fridge","sink"\]\}\]/);
  assert.equal(makeEntry({ heard: "email it to pat@example.com", did: "x" }), null);
  assert.equal(makeEntry({ heard: "call me at 916 555 0142", did: "x" }), null);
  assert.equal(scrub("my name is Pat"), "");
  assert.equal(log[1].site, "studio.eaglebuilt.ai/acme-bbq");
});

/* A stand-in designer: runs of modules laid end to end, the same tool names
   both real designers have. Proves the order is applied, not just computed. */
function fakeApp(spec) {
  let id = 0;
  const S = { mods: [], sel: null };
  const add = (type, horiz, row, pos) => { const m = { id: ++id, k: type, r: horiz ? 0 : 90, x: horiz ? pos : row, y: horiz ? row : pos }; S.mods.push(m); return m; };
  spec.main.forEach((t, i) => add(t, true, 0, i * 10));
  (spec.left || []).forEach((t, i) => add(t, false, -10, 20 + i * 10));
  (spec.right || []).forEach((t, i) => add(t, false, 500, 20 + i * 10));
  const app = {
    S,
    runs() {
      const g = {};
      S.mods.forEach(m => { const h = m.r % 180 === 0; const key = (h ? "H" : "V") + (h ? m.y : m.x); (g[key] = g[key] || []).push(m); });
      return Object.keys(g).map(k => { const horiz = k[0] === "H"; const mods = g[k].slice().sort((a, b) => horiz ? a.x - b.x : a.y - b.y); return { horiz, mods, len: mods.length * 10 }; }).sort((a, b) => b.len - a.len);
    },
    mainRow() { return S.mods.filter(m => m.r === 0 && m.y === 0); },
    stripRunOf(m) { return app.runs().find(r => r.mods.includes(m)) || null; },
    editRun(run, fn) { const list = run.mods.slice(); const ax = run.horiz ? "x" : "y"; const start = list.length ? Math.min(...list.map(m => m[ax])) : 0; fn(list); list.forEach((m, i) => { m[ax] = start + i * 10; }); },
    stripAdd(i, k) { const run = app.runs()[i]; const last = run.mods[run.mods.length - 1]; return run.horiz ? add(k, true, last.y, last.x + 10) : add(k, false, last.x, last.y + 10); },
    stripRemove(m) { S.mods.splice(S.mods.indexOf(m), 1); },
    isGapPiece(m) { return m.k === "fill"; },
    padRuns() {}, fit() {}, refresh() {},
    itemOf(m) { return m.k === "cornerpost" ? null : { type: m.k, label: m.k }; }
  };
  return app;
}
const shown = app => Object.fromEntries(buildLayout(app).runs.map(r => [r.key, r.pieces.map(p => p.type)]));

test("a designer applies the new order, across legs too", () => {
  const app = fakeApp({ main: ["grill", "fill", "fridge", "fill", "sink"], right: ["cornerpost", "pizza"] });
  let layout = buildLayout(app);
  assert.deepEqual(layout.runs.map(r => r.key + ":" + r.corner), ["main:end", "right:start"]);
  assert.ok(applyResult(app, layout, spatial("move the refrigerator to the other side of the grill", layout)));
  assert.deepEqual(shown(app), { main: ["fridge", "grill", "sink"], right: ["pizza"] });
  layout = buildLayout(app);
  assert.ok(applyResult(app, layout, spatial("move the pizza oven to the left of the sink", layout)));
  assert.deepEqual(shown(app), { main: ["fridge", "grill", "pizza", "sink"], right: [] });
  layout = buildLayout(app);
  assert.ok(applyResult(app, layout, spatial("swap the grill and the sink", layout)));
  assert.deepEqual(shown(app), { main: ["fridge", "sink", "pizza", "grill"], right: [] });
  assert.equal(app.S.mods.find(m => m.id === app.S.sel).k, "grill");
});

test("an add that says where splits into the piece and the place", () => {
  assert.deepEqual(addWhere("add a sink on the left end"), { what: "add a sink", where: "on the left end", relation: "end" });
  assert.equal(addWhere("add a sink"), null);
  assert.equal(addWhere("move the sink to the left end"), null);
  assert.equal(addWhere("remove the fridge next to the grill"), null);
  assert.equal(addWhere("add a 6 inch filler next to the grill"), null);
});

test("pointing at one piece: counts and 'all' are left to the designer", () => {
  const layout = layoutFrom({ runs: [{ key: "main", pieces: ["grill", "burner", "grill"] }] });
  assert.equal(target("remove both grills", layout), null);
  assert.equal(target("remove 2 grills", layout), null);
  assert.equal(target("remove everything", layout), null);
  assert.equal(target("remove the grill", layout), null);            // two, none selected: the designer takes the right-hand one
  assert.equal(target("remove the left grill", layout).id, 1);
  assert.equal(target("remove the grill on the right", layout).id, 3);
  assert.match(target("delete that", layout).say, /^Tap the piece first/);
  const named = layoutFrom({ runs: [{ key: "main", pieces: [{ type: "grill", words: ["blaze", "lte"] }, { type: "burner", words: ["blaze", "lte"] }, { type: "fridge", words: ["blaze"] }] }] });
  assert.match(target("remove the LTE", named).say, /^Two pieces are LTE: the grill and the side burner/);
  named.selected = 2;
  assert.equal(target("remove the LTE", named).id, 2);
});

test("a unit fitted under a grill shows in the log", () => {
  const c = { runs: [{ key: "main", corner: "", pieces: ["grill+combo", "fridge"] }], selected: "" };
  assert.deepEqual(layoutCase(layoutFrom(c)), c);
});

test("move it left is one place over; the far end needs saying", () => {
  const start = { runs: [{ key: "main", pieces: ["grill", "burner", "fridge", "sink"] }], selected: "sink#1" };
  const go = say => { const layout = layoutFrom(start); const got = spatial(say, layout); return got && got.ok ? orderOf(layout, got).main.join(" ") : got && got.same ? "same" : got; };
  assert.equal(go("move it left"), "grill burner sink fridge");
  assert.equal(go("move the fridge one spot to the right"), "grill burner sink fridge");
  assert.equal(go("move the side burner to the left"), "burner grill fridge sink");
  assert.equal(go("move it right"), "same");
  assert.equal(go("move it to the left end"), "sink grill burner fridge");
  assert.equal(go("move the fridge to the left of the grill"), "fridge grill burner sink");
  assert.equal(go("move the fridge left 6 inches"), null);      // a nudge by distance is the designer's
});

/**
 * Paver patterns. The important test here is coverage: a bond that leaves
 * holes looks fine in a thumbnail and is wrong on a driveway, and no amount
 * of looking at it catches a gap one paver wide. So the plane gets sampled
 * and every point has to land in exactly one unit.
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  UNITS, BLENDS, PATTERNS, unitOf, blendOf, patternOf,
  patternsFor, isRatio2, layUnits, takeoff, resolveBlend, CUSTOM_BLEND
} from "../site/design/yard/paver-patterns.js";

const BOX = { x: 0, y: 0, w: 240, d: 240 };

/* Count how many units contain a point. Units are axis-aligned unless the
   pattern was spun, so the unspun bonds can be checked directly. */
function hits(units, px, py) {
  let n = 0;
  for (const u of units) {
    if (px >= u.x && px < u.x + u.w && py >= u.y && py < u.y + u.h) n++;
  }
  return n;
}

/* Sample a region well inside the generated field, so running off the end of
   the lattice is not mistaken for a hole in the bond. */
function coverage(patternKey, unitKey) {
  const units = layUnits(patternKey, unitKey, BOX, {});
  const bad = { holes: 0, overlaps: 0, worstHole: null, worstOverlap: null };
  for (let i = 0; i < 60; i++) {
    for (let j = 0; j < 60; j++) {
      const px = 40 + i * 2.6667, py = 40 + j * 2.6667;
      const n = hits(units, px, py);
      if (n === 0) { bad.holes++; bad.worstHole = bad.worstHole || [px, py]; }
      else if (n > 1) { bad.overlaps++; bad.worstOverlap = bad.worstOverlap || [px, py, n]; }
    }
  }
  return bad;
}

describe("every bond covers the ground exactly once", () => {
  for (const [pattern, unit] of [
    ["stack", "holland48"], ["running", "holland48"],
    ["stack", "u1212"], ["running", "u612"],
    ["herring90", "holland48"], ["herring90", "u612"],
    ["basket", "holland48"], ["ashlar", "kit3"]
  ]) {
    test(pattern + " in " + unit + " leaves no gap and no overlap", () => {
      const r = coverage(pattern, unit);
      assert.equal(r.holes, 0, "holes, first at " + JSON.stringify(r.worstHole));
      assert.equal(r.overlaps, 0, "overlaps, first at " + JSON.stringify(r.worstOverlap));
    });
  }
});

describe("the units are the sizes that get delivered", () => {
  test("a Holland is 4 by 8, not a square approximating one", () => {
    const u = unitOf("holland48");
    assert.equal(u.w, 8); assert.equal(u.h, 4);
  });

  test("every unit in the catalogue has a real face size", () => {
    for (const u of UNITS) {
      assert.ok(u.w > 0 && u.h > 0, u.k + " has a size");
      /* A kit is several faces, so each piece needs one too -- the takeoff
         averages over them and a zero would silently halve the count. */
      for (const piece of (u.kit || [])) {
        assert.ok(piece.w > 0 && piece.h > 0, u.k + " has a piece with no size");
      }
    }
  });

  test("laid units keep the catalogue size", () => {
    const units = layUnits("stack", "holland48", BOX, {});
    for (const u of units.slice(0, 50)) {
      assert.ok((u.w === 8 && u.h === 4) || (u.w === 4 && u.h === 8),
        "got " + u.w + "x" + u.h);
    }
  });

  test("2:1 is recognised, and squares are not", () => {
    assert.equal(isRatio2(unitOf("holland48")), true);
    assert.equal(isRatio2(unitOf("u612")), true);
    assert.equal(isRatio2(unitOf("slab1224")), true);
    assert.equal(isRatio2(unitOf("u66")), false);
    assert.equal(isRatio2(unitOf("u69")), false);
  });
});

describe("the tool cannot offer a bond that would not get built", () => {
  test("herringbone is offered on 2:1 units", () => {
    const keys = patternsFor("holland48").map(p => p.k);
    assert.ok(keys.includes("herring90"));
    assert.ok(keys.includes("herring45"));
    assert.ok(keys.includes("basket"));
  });

  test("herringbone is NOT offered on a 6x9, because it does not close", () => {
    const keys = patternsFor("u69").map(p => p.k);
    assert.ok(!keys.includes("herring90"), "no 90");
    assert.ok(!keys.includes("herring45"), "no 45");
    assert.ok(!keys.includes("basket"), "no basket weave either");
    assert.ok(keys.includes("running"), "but running bond is fine");
  });

  test("the 3-piece ashlar is offered only with the kit", () => {
    assert.ok(patternsFor("kit3").map(p => p.k).includes("ashlar"));
    assert.ok(!patternsFor("holland48").map(p => p.k).includes("ashlar"));
  });

  test("the kit offers nothing but its own bond", () => {
    assert.deepEqual(patternsFor("kit3").map(p => p.k), ["ashlar"]);
  });

  test("every unit can lay at least one bond", () => {
    for (const u of UNITS) assert.ok(patternsFor(u.k).length > 0, u.k + " has none");
  });
});

describe("a paver keeps its colour across a redraw", () => {
  test("laying the same field twice gives the same colours", () => {
    const a = layUnits("running", "holland48", BOX, {});
    const b = layUnits("running", "holland48", BOX, {});
    assert.equal(a.length, b.length);
    for (let i = 0; i < a.length; i++) {
      assert.equal(a[i].ci, b[i].ci, "unit " + i + " changed colour");
      assert.equal(a[i].x, b[i].x);
    }
  });

  test("a blend actually uses all of its colours", () => {
    const units = layUnits("running", "holland48", BOX, {});
    const n = blendOf("tanchar").c.length;
    const seen = new Set(units.map(u => u.ci % n));
    assert.equal(seen.size, n, "only " + seen.size + " of " + n + " colours appear");
  });

  test("every blend has two or three colours, as a blend is sold", () => {
    for (const b of BLENDS) {
      assert.ok(b.c.length >= 2 && b.c.length <= 3, b.k + " has " + b.c.length);
      for (const c of b.c) assert.match(c, /^#[0-9A-Fa-f]{6}$/);
    }
  });
});

describe("rotation turns the field, not the units", () => {
  test("a spun field keeps the unit sizes", () => {
    const units = layUnits("running", "holland48", BOX, { rotation: 30 });
    for (const u of units.slice(0, 40)) {
      assert.ok((u.w === 8 && u.h === 4) || (u.w === 4 && u.h === 8));
      assert.ok(Math.abs(u.rot - 30 * Math.PI / 180) < 1e-9, "carries the angle");
    }
  });

  test("herringbone 45 is herringbone 90 turned a quarter of a right angle", () => {
    const a = layUnits("herring90", "holland48", BOX, {});
    const b = layUnits("herring45", "holland48", BOX, {});
    assert.equal(a[0].rot, 0, "the 90 is square to the yard");
    for (const u of b) assert.ok(Math.abs(u.rot - Math.PI / 4) < 1e-9, "the 45 is turned");
    /* A turned field is generated over the diagonal, so it covers more ground
       and holds more units -- the surplus is clipped away by the shape. It is
       bounded, though: the diagonal of a square is under 1.5 times its side. */
    assert.ok(b.length > a.length, "a turned field reaches further");
    assert.ok(b.length < a.length * 3, "but not unboundedly: " + b.length + " vs " + a.length);
  });

  test("a field is generated for the patio, not for the whole yard", () => {
    /* The first version reached for the diagonal whether or not the field was
       turned, and on a 40 x 30 patio in Holland that put the count past the
       drawing cap -- so the pattern silently fell back to a flat fill. */
    const units = layUnits("herring90", "holland48", { x:0, y:0, w:456, d:372 }, {});
    const faces = (456 * 372) / (8 * 4);
    assert.ok(units.length < faces * 2.2,
      units.length + " units to cover ground that takes " + Math.round(faces));
  });

  test("turning by nothing changes nothing", () => {
    const a = layUnits("stack", "u66", BOX, {});
    const b = layUnits("stack", "u66", BOX, { rotation: 0 });
    assert.deepEqual(a.map(u => [u.x, u.y]), b.map(u => [u.x, u.y]));
  });
});

describe("the takeoff counts real pavers", () => {
  test("a Holland covers 32 square inches, so 100 sq ft needs 450", () => {
    const t = takeoff("running", "holland48", 100);
    assert.equal(t.net, 450, "100 sq ft / (32/144) sq ft");
  });

  test("a 12x12 is one per square foot", () => {
    assert.equal(takeoff("stack", "u1212", 250).net, 250);
  });

  test("a 12x24 slab is one per two square feet", () => {
    assert.equal(takeoff("stack", "slab1224", 250).net, 125);
  });

  test("herringbone orders more over than a running bond, because of the cuts", () => {
    const run = takeoff("running", "holland48", 500);
    const her = takeoff("herring90", "holland48", 500);
    assert.equal(run.net, her.net, "the same ground needs the same pavers");
    assert.ok(her.order > run.order, "but a herringbone wastes more cutting in");
    assert.equal(run.waste, 0.05);
    assert.equal(her.waste, 0.15);
  });

  test("waste is between 5 and 15 per cent for every bond", () => {
    for (const p of PATTERNS) {
      assert.ok(p.waste >= 0.05 && p.waste <= 0.15, p.k + " wastes " + p.waste);
    }
  });

  test("the order is always at least the net, and a whole number", () => {
    for (const p of PATTERNS) {
      for (const u of UNITS) {
        if (!patternsFor(u.k).some(x => x.k === p.k)) continue;
        const t = takeoff(p.k, u.k, 437);
        assert.ok(Number.isInteger(t.order) && Number.isInteger(t.net));
        assert.ok(t.order >= t.net, p.k + "/" + u.k);
      }
    }
  });

  test("an unknown pattern or unit falls back rather than throwing", () => {
    const t = takeoff("nonsense", "nonsense", 100);
    assert.ok(t.net > 0);
    assert.equal(t.unit, UNITS[0].n);
  });
});

describe("a blend can be mixed on the spot", () => {
  test("two or three good colours are used as given", () => {
    assert.deepEqual(resolveBlend(CUSTOM_BLEND, ["#AA1122", "#223344"]),
      ["#AA1122", "#223344"]);
    assert.deepEqual(resolveBlend(CUSTOM_BLEND, ["#AA1122", "#223344", "#556677"]),
      ["#AA1122", "#223344", "#556677"]);
  });

  test("a fourth colour is dropped, because a blend is two or three", () => {
    assert.equal(resolveBlend(CUSTOM_BLEND,
      ["#111111", "#222222", "#333333", "#444444"]).length, 3);
  });

  test("one colour is not a blend, so it falls back to a real one", () => {
    const r = resolveBlend(CUSTOM_BLEND, ["#AA1122"]);
    assert.ok(r.length >= 2, "never fewer than two");
    assert.deepEqual(r, blendOf("tanchar").c);
  });

  test("junk is ignored rather than drawn", () => {
    assert.deepEqual(resolveBlend(CUSTOM_BLEND, ["red", "", null, "#GGGGGG"]),
      blendOf("tanchar").c);
    assert.deepEqual(resolveBlend(CUSTOM_BLEND, ["#AA1122", "nope", "#223344"]),
      ["#AA1122", "#223344"], "the good ones survive");
  });

  test("a named blend ignores whatever custom colours are lying about", () => {
    assert.deepEqual(resolveBlend("sierra", ["#000000", "#FFFFFF"]), blendOf("sierra").c);
  });

  test("no custom colours at all still draws something", () => {
    assert.ok(resolveBlend(CUSTOM_BLEND, undefined).length >= 2);
    assert.ok(resolveBlend(CUSTOM_BLEND, []).length >= 2);
  });
});

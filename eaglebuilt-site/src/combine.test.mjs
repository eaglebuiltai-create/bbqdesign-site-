/**
 * Combining shapes. Every expected number here was worked out on paper
 * first -- the whole point of this file is that the merged shape is never
 * assembled, so there is nothing to eyeball, and a wrong answer would look
 * exactly like a right one.
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  signedArea2, orient, classify, isInside,
  boundaryOf, regionArea, regionPerim, pointInRegion, overlaps, groupItems
} from "../site/design/yard/combine.js";
import { outline, CURVE_STEPS } from "../site/design/yard/yard-geometry.js";

const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const add = pts => ({ pts, op: "add" });
const cut = pts => ({ pts, op: "cut" });
const near = (a, b, tol, msg) =>
  assert.ok(Math.abs(a - b) <= tol, (msg || "") + " expected " + b + ", got " + a);

describe("one shape on its own measures as it always did", () => {
  test("a rectangle is width times height, and twice the two sides round", () => {
    const m = [add(box(0, 0, 100, 60))];
    near(regionArea(m), 6000, 1e-6, "area");
    near(regionPerim(m), 320, 1e-6, "perimeter");
  });

  test("winding does not change the answer", () => {
    const fwd = [add(box(0, 0, 100, 60))];
    const rev = [add(box(0, 0, 100, 60).reverse())];
    near(regionArea(rev), regionArea(fwd), 1e-6, "area flipped with the ring");
    near(regionPerim(rev), regionPerim(fwd), 1e-6, "perimeter flipped");
  });
});

describe("overlapping areas are one area, not two", () => {
  test("an L drawn as two rectangles", () => {
    /* 100x60 across the bottom and 60x100 up the side, sharing a 60x60
       corner: 6000 + 6000 - 3600 = 8400. The L walks
       100 + 60 + 40 + 40 + 60 + 100 = 400 round -- the same as the 100x100
       square it sits in, because taking a square corner out removes 40 from
       each of two edges and hands back 40 twice. */
    const m = [add(box(0, 0, 100, 60)), add(box(0, 0, 60, 100))];
    near(regionArea(m), 8400, 1e-6, "area");
    near(regionPerim(m), 400, 1e-6, "perimeter");
    near(regionPerim([add(box(0, 0, 100, 100))]), regionPerim(m), 1e-6,
      "the notched square is no shorter round than the square");
  });

  test("the same slab drawn twice is still one slab", () => {
    /* Every edge lies exactly on top of another. This is the case that
       breaks a naive merge, and the one a user creates by accident. */
    const m = [add(box(0, 0, 100, 100)), add(box(0, 0, 100, 100))];
    near(regionArea(m), 10000, 1e-6, "area");
    near(regionPerim(m), 400, 1e-6, "perimeter");
  });

  test("a small slab wholly inside a big one adds nothing", () => {
    const m = [add(box(0, 0, 100, 100)), add(box(20, 20, 20, 20))];
    near(regionArea(m), 10000, 1e-6, "area");
    near(regionPerim(m), 400, 1e-6, "perimeter");
  });

  test("two slabs butted flush are one pour, and the join is not an edge", () => {
    /* 0-100 and 100-200, both 60 deep, make one 200x60. The shared line at
       x=100 is inside the finished slab and must not be counted: adding the
       two perimeters separately would give 640. */
    const m = [add(box(0, 0, 100, 60)), add(box(100, 0, 100, 60))];
    near(regionArea(m), 12000, 1e-6, "area");
    near(regionPerim(m), 520, 1e-6, "perimeter");
  });

  test("two slabs nowhere near each other still add up", () => {
    const m = [add(box(0, 0, 100, 60)), add(box(500, 500, 40, 40))];
    near(regionArea(m), 6000 + 1600, 1e-6, "area");
    near(regionPerim(m), 320 + 160, 1e-6, "perimeter");
  });

  test("three overlapping slabs do not count the middle twice", () => {
    const m = [add(box(0, 0, 100, 100)), add(box(50, 0, 100, 100)),
               add(box(100, 0, 100, 100))];
    near(regionArea(m), 200 * 100, 1e-6, "one 200x100 slab");
    near(regionPerim(m), 600, 1e-6, "perimeter");
  });
});

describe("a cut-out takes ground away and gives edge back", () => {
  test("a hole in the middle", () => {
    /* 100x100 less a 20x20 hole: 9600, and the hole is edged too, so the
       perimeter goes UP, 400 + 80. */
    const m = [add(box(0, 0, 100, 100)), cut(box(20, 20, 20, 20))];
    near(regionArea(m), 9600, 1e-6, "area");
    near(regionPerim(m), 480, 1e-6, "perimeter");
  });

  test("a notch bitten out of an edge", () => {
    /* The cut hangs off the left side, so only 10 x 20 of it lands on the
       slab. The 20 of left edge it ate is gone and three sides of the notch,
       10 + 20 + 10, take its place: 400 - 20 + 40. */
    const m = [add(box(0, 0, 100, 100)), cut(box(-10, 40, 20, 20))];
    near(regionArea(m), 9800, 1e-6, "area");
    near(regionPerim(m), 420, 1e-6, "perimeter");
  });

  test("a cut-out that misses everything changes nothing", () => {
    const m = [add(box(0, 0, 100, 100)), cut(box(500, 500, 20, 20))];
    near(regionArea(m), 10000, 1e-6, "area");
    near(regionPerim(m), 400, 1e-6, "perimeter");
  });

  test("a cut that slices the slab clean in two", () => {
    /* A 10-wide band straight through: 100x100 less 10x100 = 9000, and the
       result is two 45x100 slabs, 2 x (2 x 145) = 580. */
    const m = [add(box(0, 0, 100, 100)), cut(box(45, -20, 10, 140))];
    near(regionArea(m), 9000, 1e-6, "area");
    near(regionPerim(m), 580, 1e-6, "perimeter");
  });

  test("a cut-out swallowing the whole slab leaves nothing", () => {
    const m = [add(box(0, 0, 100, 100)), cut(box(-10, -10, 120, 120))];
    near(regionArea(m), 0, 1e-6, "area");
    near(regionPerim(m), 0, 1e-6, "perimeter");
  });

  test("a cut only bites the slab it lands on", () => {
    const m = [add(box(0, 0, 100, 100)), add(box(300, 0, 100, 100)),
               cut(box(20, 20, 20, 20))];
    near(regionArea(m), 10000 - 400 + 10000, 1e-6, "area");
  });
});

describe("curves combine like anything else", () => {
  const circle = (x, y, d) =>
    outline({ x, y, w: d, d: d, shape: "round", type: "firepit" }, CURVE_STEPS);

  test("a circle on its own is still pi r squared", () => {
    const m = [add(circle(0, 0, 100))];
    near(regionArea(m), Math.PI * 50 * 50, 2, "area");
    near(regionPerim(m), Math.PI * 100, 0.1, "perimeter");
  });

  test("two circles that miss each other add up", () => {
    const m = [add(circle(0, 0, 100)), add(circle(400, 0, 100))];
    near(regionArea(m), 2 * Math.PI * 2500, 4, "area");
  });

  test("a round cut-out in a square slab", () => {
    const m = [add(box(0, 0, 200, 200)), cut(circle(50, 50, 100))];
    near(regionArea(m), 40000 - Math.PI * 2500, 2, "area");
    near(regionPerim(m), 800 + Math.PI * 100, 0.2, "perimeter");
  });

  test("a circle sitting on the corner of a slab", () => {
    /* A quarter of the circle lands on the slab, so the union gains the
       other three quarters. */
    const m = [add(box(0, 0, 200, 200)), add(circle(-50, -50, 100))];
    near(regionArea(m), 40000 + Math.PI * 2500 * 0.75, 3, "area");
  });
});

describe("the shape knows what is inside it", () => {
  test("inside one slab, inside the union", () => {
    const m = [add(box(0, 0, 100, 60)), add(box(0, 0, 60, 100))];
    assert.equal(pointInRegion([50, 30], m), true, "in the first");
    assert.equal(pointInRegion([30, 90], m), true, "in the second");
    assert.equal(pointInRegion([90, 90], m), false, "in the notch of the L");
    assert.equal(pointInRegion([150, 30], m), false, "right out");
  });

  test("a hole is not inside, however surrounded it is", () => {
    const m = [add(box(0, 0, 100, 100)), cut(box(40, 40, 20, 20))];
    assert.equal(pointInRegion([50, 50], m), false, "the middle of the hole");
    assert.equal(pointInRegion([10, 10], m), true, "beside it");
  });

  test("on the edge counts as on the slab", () => {
    const m = [add(box(0, 0, 100, 100))];
    assert.equal(pointInRegion([0, 50], m), true, "you can grab your own edge");
  });
});

describe("touching counts, passing by does not", () => {
  test("overlapping, flush and apart", () => {
    assert.equal(overlaps(box(0, 0, 100, 100), box(50, 50, 100, 100)), true, "overlapping");
    assert.equal(overlaps(box(0, 0, 100, 100), box(100, 0, 100, 100)), true, "flush");
    assert.equal(overlaps(box(0, 0, 100, 100), box(101, 0, 100, 100)), false, "an inch apart");
    assert.equal(overlaps(box(0, 0, 100, 100), box(20, 20, 10, 10)), true, "swallowed");
    assert.equal(overlaps(box(20, 20, 10, 10), box(0, 0, 100, 100)), true, "swallowing");
  });
});

describe("items are grouped into the pours they really are", () => {
  const ringOf = it => box(it.x, it.y, it.w, it.d);
  const same = (a, b) => a.mat === b.mat;
  const mk = (x, y, w, d, mat, op) => ({ x, y, w, d, mat: mat || "stamped", op: op || "add" });

  test("overlapping areas of one surface become one group", () => {
    const items = [mk(0, 0, 100, 60), mk(0, 0, 60, 100)];
    assert.equal(groupItems(items, ringOf, same).length, 1);
  });

  test("two surfaces touching stay two jobs", () => {
    const items = [mk(0, 0, 100, 60, "stamped"), mk(100, 0, 100, 60, "standard")];
    assert.equal(groupItems(items, ringOf, same).length, 2, "concrete and pavers are not one pour");
  });

  test("a chain of overlaps is one group, however long", () => {
    const items = [mk(0, 0, 100, 60), mk(80, 0, 100, 60), mk(160, 0, 100, 60)];
    const g = groupItems(items, ringOf, same);
    assert.equal(g.length, 1);
    assert.equal(g[0].length, 3);
  });

  test("a cut-out joins whatever it bites, surface or not", () => {
    const items = [mk(0, 0, 100, 100, "stamped"), mk(20, 20, 20, 20, "standard", "cut")];
    const g = groupItems(items, ringOf, same);
    assert.equal(g.length, 1, "the cut belongs to the slab it lands on");
    assert.equal(g[0].length, 2);
  });

  test("a cut-out that bit nothing is not a quote line of its own", () => {
    const items = [mk(0, 0, 100, 100), mk(500, 500, 20, 20, "stamped", "cut")];
    const g = groupItems(items, ringOf, same);
    assert.equal(g.length, 1, "the stray cut is not a group");
    assert.equal(g[0].length, 1);
  });

  test("areas that never touch stay separate", () => {
    const items = [mk(0, 0, 100, 60), mk(500, 500, 40, 40)];
    assert.equal(groupItems(items, ringOf, same).length, 2);
  });
});

describe("the boundary is what both numbers are read from", () => {
  test("area and perimeter come from the same surviving edges", () => {
    /* The invariant the whole planner rests on: there is one boundary, and
       both numbers are sums over it, so a shape can never price differently
       from how it looks. */
    const m = [add(box(0, 0, 100, 60)), add(box(0, 0, 60, 100)), cut(box(10, 10, 20, 20))];
    const edges = boundaryOf(m);
    let a = 0, p = 0;
    for (const e of edges) {
      a += e.a[0] * e.b[1] - e.b[0] * e.a[1];
      p += Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
    }
    near(Math.abs(a) / 2, regionArea(m), 1e-9, "area");
    near(p, regionPerim(m), 1e-9, "perimeter");
    near(regionArea(m), 8400 - 400, 1e-6, "the L less its cut-out");
  });

  test("no shape at all measures nothing rather than throwing", () => {
    near(regionArea([]), 0, 1e-9);
    near(regionPerim([]), 0, 1e-9);
    assert.equal(pointInRegion([0, 0], []), false);
    near(regionArea([cut(box(0, 0, 10, 10))]), 0, 1e-9, "a cut with nothing to cut");
  });
});

describe("a cut-out joins groups to itself, never to each other", () => {
  const ringOf = it => box(it.x, it.y, it.w, it.d);
  const same = (a, b) => a.mat === b.mat;
  const mk = (x, y, w, d, mat, op) => ({ x, y, w, d, mat: mat || "stamped", op: op || "add" });

  test("a cut across two surfaces does not make them one pour", () => {
    /* The bug this exists for: the cut-out was joined to whatever it touched
       by the same union-find as the slabs, so it bridged them. The paver
       patio was then quoted as stamped concrete and lost its own line. */
    const items = [mk(0, 0, 100, 100, "stamped"), mk(200, 0, 100, 100, "standard"),
                   mk(90, 40, 120, 20, undefined, "cut")];
    const g = groupItems(items, ringOf, same);
    assert.equal(g.length, 2, "concrete and pavers stay two jobs");
    for (const grp of g) {
      assert.equal(grp.filter(i => items[i].op !== "cut").length, 1, "one slab each");
      assert.ok(grp.includes(2), "and both are bitten by the cut");
    }
  });

  test("a cut across two separate slabs of the SAME surface still joins nothing", () => {
    /* Same surface, but far enough apart to be two pours. A cut-out touching
       both does not weld them into one. */
    const items = [mk(0, 0, 100, 100), mk(200, 0, 100, 100),
                   mk(90, 40, 120, 20, undefined, "cut")];
    const g = groupItems(items, ringOf, same);
    assert.equal(g.length, 2, "still two pours");
  });

  test("a cut takes ground from every slab it bites", () => {
    const items = [mk(0, 0, 100, 100), mk(200, 0, 100, 100),
                   mk(90, 40, 120, 20, undefined, "cut")];
    const g = groupItems(items, ringOf, same);
    const areas = g.map(grp => regionArea(grp.map(i => ({
      pts: ringOf(items[i]), op: items[i].op
    }))));
    /* 10 x 20 off the first, 10 x 20 off the second. */
    for (const a of areas) near(a, 10000 - 200, 1e-6, "each slab loses its own bite");
  });

  test("two slabs of one surface that overlap are still one group", () => {
    const items = [mk(0, 0, 100, 60), mk(0, 0, 60, 100), mk(10, 10, 20, 20, undefined, "cut")];
    const g = groupItems(items, ringOf, same);
    assert.equal(g.length, 1);
    assert.equal(g[0].length, 3, "both slabs and the cut");
  });
});

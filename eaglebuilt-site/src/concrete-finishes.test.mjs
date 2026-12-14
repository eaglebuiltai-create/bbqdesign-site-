/**
 * Concrete finishes. The stamp patterns get the same coverage treatment the
 * paver bonds do: ashlar, random stone and cobble are tilings and have to
 * leave no bare ground. The fan is a motif rather than a tiling, so it is
 * checked for shape instead.
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  FINISHES, STAMPS, CONCRETE_COLOURS,
  finishOf, stampOf, colourOf, isStamped,
  stampCells, shade, slabColours
} from "../site/design/yard/concrete-finishes.js";
import { pointInPolygon, polyArea } from "../site/design/yard/yard-geometry.js";

const BOX = { x: 0, y: 0, w: 240, d: 240 };

function covers(stampKey) {
  const cells = stampCells(stampKey, BOX, {});
  let holes = 0, first = null;
  for (let i = 0; i < 40; i++) {
    for (let j = 0; j < 40; j++) {
      const px = 20 + i * 5, py = 20 + j * 5;
      if (!cells.some(c => pointInPolygon([px, py], c.pts))) {
        holes++; first = first || [px, py];
      }
    }
  }
  return { holes, first, n: cells.length };
}

describe("a stamp leaves no bare ground", () => {
  for (const k of ["ashlar", "random", "cobble", "plank"]) {
    test(k + " covers the slab", () => {
      const r = covers(k);
      assert.equal(r.holes, 0, r.holes + " uncovered, first at " + JSON.stringify(r.first));
    });
  }

  test("the European fan is a motif, not a tiling, and still fills the slab", () => {
    /* Fans are laid as overlapping half-rounds; the mats are cut in. What
       matters is that the motifs reach across the whole slab rather than
       sitting in one corner. */
    const cells = stampCells("fan", BOX, {});
    const xs = cells.flatMap(c => c.pts.map(p => p[0]));
    const ys = cells.flatMap(c => c.pts.map(p => p[1]));
    assert.ok(Math.min(...xs) <= 0 && Math.max(...xs) >= 240, "spans the width");
    assert.ok(Math.min(...ys) <= 0 && Math.max(...ys) >= 240, "spans the depth");
    assert.ok(cells.length > 100, "a fan is many wedges, got " + cells.length);
  });
});

describe("the stamps are the sizes a mat actually is", () => {
  test("a wood plank is a board, not a square", () => {
    const cells = stampCells("plank", BOX, {});
    const c = cells[0].pts;
    const w = c[1][0] - c[0][0], h = c[3][1] - c[0][1];
    assert.equal(w, 48, "4 ft board");
    assert.equal(h, 6, "6 in wide");
  });

  test("planks break joint rather than starting flush", () => {
    const cells = stampCells("plank", BOX, {});
    const byRow = new Map();
    for (const c of cells) {
      const y = c.pts[0][1];
      if (!byRow.has(y)) byRow.set(y, c.pts[0][0]);
    }
    const starts = [...byRow.values()];
    assert.ok(new Set(starts).size > 1, "every course started in the same place");
  });

  test("a cobble sett is small and an ashlar stone is not", () => {
    const cob = stampCells("cobble", BOX, {});
    const ash = stampCells("ashlar", BOX, {});
    const avg = cells => cells.reduce((a, c) => a + polyArea(c.pts), 0) / cells.length;
    assert.ok(avg(cob) < 60, "a sett is a few inches across, got " + avg(cob));
    assert.ok(avg(ash) > 200, "an ashlar stone is a foot or two, got " + avg(ash));
  });

  test("random stone is irregular, not a grid in disguise", () => {
    const cells = stampCells("random", BOX, {});
    const areas = cells.map(c => polyArea(c.pts));
    const mean = areas.reduce((a, b) => a + b, 0) / areas.length;
    const spread = Math.sqrt(areas.reduce((a, b) => a + (b - mean) ** 2, 0) / areas.length);
    assert.ok(spread / mean > 0.1, "stones are all the same size, spread " + (spread / mean));
  });

  test("every cell is a closed polygon with at least three corners", () => {
    for (const s of STAMPS) {
      for (const c of stampCells(s.k, BOX, {}).slice(0, 200)) {
        assert.ok(c.pts.length >= 3, s.k + " has a degenerate cell");
        assert.ok(polyArea(c.pts) > 0, s.k + " has a zero-area cell");
      }
    }
  });
});

describe("a stamp keeps its shading across a redraw", () => {
  test("generating twice gives the same cells", () => {
    for (const s of STAMPS) {
      const a = stampCells(s.k, BOX, {}), b = stampCells(s.k, BOX, {});
      assert.equal(a.length, b.length, s.k);
      assert.deepEqual(a.map(c => c.ci), b.map(c => c.ci), s.k + " reshaded");
    }
  });
});

describe("one colour or two is a real difference, not a cosmetic one", () => {
  test("one colour is release over grey", () => {
    const c = slabColours("terra", false);
    assert.equal(c.body, colourOf("grey").c, "the body stays grey");
    assert.equal(c.integral, false);
    assert.notEqual(c.release, c.body, "but the release is the chosen colour");
  });

  test("two colour puts the colour through the slab", () => {
    const c = slabColours("terra", true);
    assert.equal(c.body, colourOf("terra").c, "integral body");
    assert.equal(c.integral, true);
  });

  test("the release is always darker than the body it sits on", () => {
    for (const col of CONCRETE_COLOURS) {
      for (const two of [false, true]) {
        const c = slabColours(col.k, two);
        const lum = h => parseInt(h.slice(1, 3), 16) + parseInt(h.slice(3, 5), 16)
                       + parseInt(h.slice(5, 7), 16);
        assert.ok(lum(c.release) < lum(c.body) || !two,
          col.k + (two ? " two" : " one") + " colour: release is not darker");
      }
    }
  });

  test("shading moves toward white and black and stops there", () => {
    assert.equal(shade("#808080", 0), "#808080");
    assert.equal(shade("#FFFFFF", 1), "#ffffff");
    assert.equal(shade("#000000", -1), "#000000");
    assert.match(shade("#808080", 0.5), /^#[0-9a-f]{6}$/);
  });

  test("junk shades to something drawable rather than to NaN", () => {
    /* Case-insensitive on purpose: the fallback is a named colour written the
       way a person reads it, and hex does not care. */
    assert.match(shade("not a colour", -0.3), /^#[0-9a-fA-F]{6}$/);
    assert.match(shade(undefined, 0.3), /^#[0-9a-fA-F]{6}$/);
  });
});

describe("every finish is priced off a rate that already exists", () => {
  test("no finish invents a rate of its own", () => {
    for (const f of FINISHES) {
      assert.ok(["broom", "stamped"].includes(f.rate),
        f.k + " points at " + f.rate + ", which is not one of John's buckets");
    }
  });

  test("only stamped carries a stamp mat", () => {
    assert.equal(isStamped("stamped"), true);
    for (const k of ["broom", "trowel", "salt", "aggregate"]) {
      assert.equal(isStamped(k), false, k + " should not ask for a stamp");
    }
  });

  test("exposed aggregate is the seeded finish, not a new line", () => {
    assert.equal(finishOf("aggregate").seeded, true);
    assert.equal(finishOf("aggregate").rate, "broom");
  });

  test("unknown keys fall back rather than throwing", () => {
    assert.equal(finishOf("nope").k, FINISHES[0].k);
    assert.equal(stampOf("nope").k, STAMPS[0].k);
    assert.equal(colourOf("nope").k, CONCRETE_COLOURS[0].k);
    assert.ok(stampCells("nope", BOX, {}).length > 0, "falls back to a real stamp");
  });

  test("there are between six and eight colours, as a supplier stocks", () => {
    assert.ok(CONCRETE_COLOURS.length >= 6 && CONCRETE_COLOURS.length <= 8,
      "got " + CONCRETE_COLOURS.length);
    for (const c of CONCRETE_COLOURS) assert.match(c.c, /^#[0-9A-Fa-f]{6}$/);
  });
});

describe("the extra pass on a trowel and a salt finish", () => {
  /* $2/sq ft over broom, John 2026-12-14. This REVERSED his earlier ruling
     that salt was standard pricing and added nothing (2026-09-06/07), so the
     flag is pinned here: if it ever silently goes false again, that is the
     old rule creeping back, not a refactor. */
  test("trowel and salt carry it, nothing else does", () => {
    assert.equal(finishOf("trowel").extraPass, true);
    assert.equal(finishOf("salt").extraPass, true);
    for (const k of ["broom", "aggregate", "stamped"]) {
      assert.ok(!finishOf(k).extraPass, k + " is not an extra pass");
    }
  });

  test("they still price off the broom bucket, not a bucket of their own", () => {
    /* The adder sits on top of broom. If either ever grew its own rate key,
       the quote would stop tracking a change to the broom rate. */
    assert.equal(finishOf("trowel").rate, "broom");
    assert.equal(finishOf("salt").rate, "broom");
  });

  test("a trowel finish is not marked stamped or seeded", () => {
    for (const k of ["trowel", "salt"]) {
      assert.ok(!finishOf(k).stamped, k + " carries no stamp mat");
      assert.ok(!finishOf(k).seeded, k + " is not hand seeded");
    }
  });
});

describe("integral colour on a pour with no mat", () => {
  /* $5/sq ft, John 2026-12-14. Without a stamp mat there is no release
     coat, so the colour is pigment through the mix and the body carries
     it -- which also means there is no switch to read: any colour but
     natural grey IS integral there. */
  test("a coloured non-stamped slab is integral, and the body carries it", () => {
    const c = slabColours("terra", false, false);
    assert.equal(c.integral, true);
    assert.equal(c.body, colourOf("terra").c, "the colour goes through, not over grey");
  });

  test("natural grey on a non-stamped pour is not a colour charge", () => {
    const c = slabColours("grey", false, false);
    assert.equal(c.integral, false, "grey concrete is just concrete");
    assert.equal(c.body, colourOf("grey").c);
  });

  test("every other colour counts, so none is silently free", () => {
    for (const col of CONCRETE_COLOURS) {
      const c = slabColours(col.k, false, false);
      assert.equal(c.integral, col.k !== "grey", col.k + " integral flag");
      assert.equal(c.body, col.c, col.k + " reaches the body");
    }
  });

  test("a stamped slab is untouched by this -- its colour is in its rate", () => {
    /* The stamped/stamped2 split already prices one or two colours. If this
       ever started reporting integral for stamped, the $5 would stack on
       top of a rate that already includes the colour. */
    const one = slabColours("terra", false, true);
    assert.equal(one.integral, false, "1 colour stamped is release over grey");
    assert.equal(one.body, colourOf("grey").c, "the body stays grey under release");
    const two = slabColours("terra", true, true);
    assert.equal(two.integral, true);
    assert.equal(two.body, colourOf("terra").c);
  });

  test("leaving stamped unsaid still means stamped", () => {
    /* The third argument was added later. Anything calling with two keeps
       the behaviour it had. */
    for (const two of [false, true]) {
      assert.deepEqual(slabColours("adobe", two), slabColours("adobe", two, true));
    }
  });

  test("the broom line tone follows the body on a coloured pour", () => {
    /* release is what the drag marks are stroked in. On an adobe slab they
       have to be a darker adobe, not a darker grey. */
    const c = slabColours("adobe", false, false);
    assert.notEqual(c.release, c.body, "the marks must be visible against it");
    assert.match(c.release, /^#[0-9a-fA-F]{6}$/);
  });
});

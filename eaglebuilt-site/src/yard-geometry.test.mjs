/**
 * Yard geometry. The planner's one promise is that the shape drawn and the
 * shape priced are the same polygon, so most of these tests check a measured
 * number against the closed-form one it is standing in for.
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  outline, ovalOutline, arcPoints, polyArea, polyPerim, hitShape, pointInPolygon,
  edgeLength, edgeMid, edgePoints, polylineLen, arcLen,
  radii, corners, curved, isRound, sqftOf, perimFtOf, CURVE_STEPS
} from "../site/design/yard/yard-geometry.js";

const rect = (w, d, extra) => Object.assign({ x: 0, y: 0, w, d, type: "patio" }, extra || {});
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol,
  (msg || "") + " expected ~" + b + " got " + a);

describe("the plain rectangle still measures exactly", () => {
  test("area and perimeter of a 20 x 30 patio", () => {
    const p = outline(rect(240, 360));
    assert.equal(polyArea(p), 240 * 360);
    assert.equal(polyPerim(p), 2 * (240 + 360));
    assert.equal(sqftOf(rect(240, 360)), 600);
  });

  test("a square is not reported as curved", () => {
    assert.equal(curved(rect(120, 120)), false);
  });

  test("corners wind clockwise from the top left", () => {
    assert.deepEqual(corners(rect(10, 20)), [[0, 0], [10, 0], [10, 20], [0, 20]]);
  });
});

describe("outline knows about circles", () => {
  /* A round fire pit was always drawn round and priced round, by a special
     case in draw() and a closed-form pi x d in priceItem(). What it was not
     was ROUND TO outline(), which is what hit-testing and the drag handles
     read — so it could be grabbed by a corner of a bounding box it does not
     have. These pin the one polygon everything now shares. */
  test("a round item measures as a circle, not as its bounding box", () => {
    const pit = { x: 0, y: 0, w: 60, d: 60, type: "firepit", shape: "round" };
    const square = polyPerim(outline(rect(60, 60)));
    const round = polyPerim(outline(pit, CURVE_STEPS));
    assert.equal(square, 240);
    assert.ok(round < square, "a circle must be shorter round than its box");
    near(round, Math.PI * 60, 0.05, "circumference");
  });

  test("area matches pi r squared", () => {
    const pit = { x: 10, y: 20, w: 96, d: 96, shape: "round" };
    near(polyArea(outline(pit, CURVE_STEPS)), Math.PI * 48 * 48, 1.5, "area");
  });

  test("the polygon stands in for the ideal circle closely enough to price", () => {
    /* An inscribed polygon always reads short. At 180 segments that is
       0.005% on the perimeter and 0.02% on the area — about sixty cents on
       the $3,250 fire pit minimum, and in the customer's favour. */
    const p = ovalOutline({ x: 0, y: 0, w: 120, d: 120 }, CURVE_STEPS);
    const perimErr = Math.abs(polyPerim(p) - Math.PI * 120) / (Math.PI * 120);
    const areaErr = Math.abs(polyArea(p) - Math.PI * 3600) / (Math.PI * 3600);
    assert.ok(perimErr < 0.0001, "perimeter error " + perimErr);
    assert.ok(areaErr < 0.0005, "area error " + areaErr);
  });

  test("an ellipse uses both axes", () => {
    const oval = { x: 0, y: 0, w: 200, d: 100, shape: "ellipse" };
    near(polyArea(outline(oval, CURVE_STEPS)), Math.PI * 100 * 50, 4, "ellipse area");
  });

  test("a circle is centred in its bounding box", () => {
    const p = ovalOutline({ x: 50, y: 70, w: 40, d: 40 }, 64);
    const xs = p.map(q => q[0]), ys = p.map(q => q[1]);
    near((Math.min(...xs) + Math.max(...xs)) / 2, 70, 1e-6, "centre x");
    near((Math.min(...ys) + Math.max(...ys)) / 2, 90, 1e-6, "centre y");
  });

  test("round shapes report as curved", () => {
    assert.equal(isRound({ shape: "round" }), true);
    assert.equal(isRound({ shape: "ellipse" }), true);
    assert.equal(isRound({ shape: "rect" }), false);
    assert.equal(curved({ x: 0, y: 0, w: 10, d: 10, shape: "round" }), true);
  });
});

describe("typed arc edges", () => {
  test("a radius equal to half the chord is a semicircle", () => {
    const a = [0, 0], b = [120, 0];
    const pts = [a, ...arcPoints(a, b, 60, [0, -1]), b];
    near(polyPerim(pts) - 120, Math.PI * 60, 0.3, "semicircle arc length");
  });

  test("a bigger radius gives a flatter arc", () => {
    const a = [0, 0], b = [120, 0];
    const tight = polyPerim([a, ...arcPoints(a, b, 60, [0, -1]), b]);
    const loose = polyPerim([a, ...arcPoints(a, b, 300, [0, -1]), b]);
    assert.ok(loose < tight, "a 25 ft radius must be flatter than a 5 ft one");
    assert.ok(loose > 240, "but still longer than the straight chord there and back");
  });

  test("a radius too small for the chord clamps to the semicircle, never NaN", () => {
    const a = [0, 0], b = [120, 0];
    const pts = arcPoints(a, b, 5, [0, -1]);
    assert.ok(pts.length > 0);
    assert.ok(pts.every(p => isFinite(p[0]) && isFinite(p[1])), "no NaN from sqrt of a negative");
    near(polyPerim([a, ...pts, b]) - 120, Math.PI * 60, 0.3, "clamped to semicircle");
  });

  test("the sign of the radius chooses which way it bulges", () => {
    const a = [0, 0], b = [120, 0];
    const out = arcPoints(a, b, 80, [0, -1]);
    const back = arcPoints(a, b, -80, [0, -1]);
    assert.ok(out.every(p => p[1] <= 0.001), "positive bulges along the normal");
    assert.ok(back.every(p => p[1] >= -0.001), "negative bulges against it");
  });

  test("a zero-length chord yields nothing rather than dividing by zero", () => {
    assert.deepEqual(arcPoints([5, 5], [5, 5], 40, [0, -1]), []);
  });

  test("a typed arc enlarges the patio it bulges out of", () => {
    const flat = sqftOf(rect(240, 360));
    const bowed = sqftOf(rect(240, 360, { arc: [200, 0, 0, 0] }));
    assert.ok(bowed > flat, "an outward arc adds area");
  });

  test("a typed radius wins over a dragged bow on the same edge", () => {
    const both = sqftOf(rect(240, 360, { arc: [200, 0, 0, 0], cv: [60, 0, 0, 0] }));
    const arcOnly = sqftOf(rect(240, 360, { arc: [200, 0, 0, 0] }));
    assert.equal(both, arcOnly, "cv must be ignored where arc is set");
  });

  test("the dragged bow still works where no radius is typed", () => {
    const flat = sqftOf(rect(240, 360));
    const bowed = sqftOf(rect(240, 360, { cv: [24, 0, 0, 0] }));
    assert.ok(bowed > flat, "the existing bow handle must keep working");
  });
});

describe("corner radii stay inside the shape", () => {
  test("one huge radius is capped at half the short side", () => {
    const r = radii(rect(120, 80, { r: [9999, 0, 0, 0] }));
    assert.equal(r[0], 40);
  });

  test("two radii on one edge cannot together exceed it", () => {
    const r = radii(rect(100, 400, { r: [80, 80, 0, 0] }));
    assert.ok(r[0] + r[1] <= 100.001, "top edge is 100 but radii sum " + (r[0] + r[1]));
  });

  test("clamping converges instead of walking round the box forever", () => {
    const r = radii(rect(100, 100, { r: [9999, 9999, 9999, 9999] }));
    assert.ok(r.every(v => v <= 50.001), "each capped at half the short side");
  });

  test("a rounded rectangle is smaller than the box but bigger than its inscribed circle", () => {
    const box = sqftOf(rect(240, 240));
    const rounded = sqftOf(rect(240, 240, { r: [120, 120, 120, 120] }));
    const circle = sqftOf({ x: 0, y: 0, w: 240, d: 240, shape: "round" });
    near(rounded, circle, 0.5, "all four radii at half the side IS the circle");
    assert.ok(rounded < box);
  });
});

describe("the price basis comes from the drawn polygon", () => {
  test("perimFtOf a round pit is its circumference, not its box", () => {
    near(perimFtOf({ x: 0, y: 0, w: 60, d: 60, shape: "round" }), Math.PI * 5, 0.01);
  });

  test("sqft is area over 144, in feet", () => {
    assert.equal(sqftOf(rect(144, 144)), 144);
  });

  test("moving a shape changes neither area nor perimeter", () => {
    const a = rect(240, 360, { r: [30, 0, 12, 0], cv: [0, 18, 0, 0] });
    const b = Object.assign({}, a, { x: 913, y: -457 });
    near(sqftOf(a), sqftOf(b), 1e-9, "area is translation invariant");
    near(perimFtOf(a), perimFtOf(b), 1e-9, "perimeter is translation invariant");
  });
});

describe("hit testing follows the shape, not the box", () => {
  test("a circle is not grabbed by a corner it does not have", () => {
    const pit = { x: 0, y: 0, w: 100, d: 100, shape: "round" };
    assert.equal(hitShape(pit, 50, 50), true, "the middle is inside");
    assert.equal(hitShape(pit, 3, 3), false, "the top-left corner of the box is not");
    assert.equal(hitShape(pit, 50, 2), true, "but the top of the circle is");
  });

  test("a rectangle is still hit anywhere in its box", () => {
    const p = { x: 10, y: 10, w: 100, d: 50, type: "patio" };
    for (const [x, y] of [[11, 11], [109, 59], [60, 35], [11, 59]]) {
      assert.equal(hitShape(p, x, y), true, x + "," + y + " should hit");
    }
    assert.equal(hitShape(p, 9, 35), false, "just outside the left edge");
    assert.equal(hitShape(p, 60, 61), false, "below the bottom edge");
  });

  test("the notch cut by an inward bow belongs to whatever is behind it", () => {
    const flat = { x: 0, y: 0, w: 200, d: 200, type: "patio" };
    const bowed = Object.assign({}, flat, { cv: [-40, 0, 0, 0] });
    assert.equal(hitShape(flat, 100, 10), true, "flat top edge covers this point");
    assert.equal(hitShape(bowed, 100, 10), false, "bowed inward, it no longer does");
  });

  test("a point outside the bounding box is rejected without flattening", () => {
    assert.equal(hitShape({ x: 0, y: 0, w: 10, d: 10 }, 999, 999), false);
  });
});

describe("a single edge can be measured on its own", () => {
  test("a straight edge measures its side", () => {
    const p = rect(240, 360);
    near(edgeLength(p, 0), 240, 1e-9, "top");
    near(edgeLength(p, 1), 360, 1e-9, "right");
    near(edgeLength(p, 2), 240, 1e-9, "bottom");
    near(edgeLength(p, 3), 360, 1e-9, "left");
  });

  test("a corner radius shortens the two edges it eats into", () => {
    const p = rect(240, 360, { r: [30, 0, 0, 0] });
    near(edgeLength(p, 0), 210, 1e-9, "top loses the radius");
    near(edgeLength(p, 3), 330, 1e-9, "left loses it too");
    near(edgeLength(p, 2), 240, 1e-9, "the far edge is untouched");
  });

  test("a bowed edge measures longer than its chord", () => {
    const p = rect(240, 360, { cv: [36, 0, 0, 0] });
    assert.ok(edgeLength(p, 0) > 240, "a bow adds length");
    near(edgeLength(p, 2), 240, 1e-9, "and only to its own edge");
  });

  test("a typed semicircle on a 20 ft edge measures pi x 10 ft", () => {
    const p = rect(240, 360, { arc: [120, 0, 0, 0] });
    near(edgeLength(p, 0), Math.PI * 120, 0.3, "half circle on the top edge");
  });

  test("the four edges plus the four corners are the whole perimeter", () => {
    const p = rect(240, 360, { r: [30, 18, 0, 42], cv: [0, 24, 0, 0] });
    let sum = 0;
    for (let e = 0; e < 4; e++) sum += edgeLength(p, e);
    for (let i = 0; i < 4; i++) sum += arcLen(p, i);
    near(sum, polyPerim(outline(p, CURVE_STEPS)), 0.5, "edges + corners = perimeter");
  });

  test("an edge midpoint lies halfway ALONG the edge, not at its corner", () => {
    /* This is what the first version got wrong: a straight edge is two points,
       so taking the middle ELEMENT of the array returned the far corner, and
       every dimension on the drawing sat on a corner instead of an edge. */
    const flat = edgeMid(rect(240, 360), 0);
    near(flat.pt[0], 120, 1e-9, "halfway across the 20 ft top edge");
    near(flat.pt[1], 0, 1e-9, "the flat top edge sits at y=0");
    const right = edgeMid(rect(240, 360), 1);
    near(right.pt[0], 240, 1e-9, "the right edge is at x=w");
    near(right.pt[1], 180, 1e-9, "halfway down it");
    const off = edgeMid(rect(240, 360, { r: [60, 0, 0, 0] }), 0);
    near(off.pt[0], (60 + 240) / 2, 1e-9, "a corner radius shifts the middle along");
    const bowed = edgeMid(rect(240, 360, { cv: [36, 0, 0, 0] }), 0);
    assert.ok(bowed.pt[1] < -1, "an outward bow pushes the midpoint above it");
    assert.deepEqual(flat.nm, [0, -1], "and the top edge faces up");
  });
});

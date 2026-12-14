/**
 * EAGLEBUILT AI — YARD GEOMETRY
 *
 * Every shape in the backyard planner reduces to one closed polygon of
 * inches, and area, perimeter and price are all measured from that single
 * polygon. That is the rule the planner has always held and the reason it
 * can be trusted: a curve cannot price differently from how it looks,
 * because the thing drawn and the thing measured are the same array of
 * points.
 *
 * This module exists so that rule can be tested — it used to live inline in
 * index.html where nothing could reach it.
 *
 * It also ends a split the planner had grown. A round fire pit was drawn by
 * a special case in draw() calling ctx.ellipse, and priced by a closed-form
 * pi x d in priceItem(), while outline() knew only about rectangles. Both
 * numbers were right, so nobody was ever over-billed, but the circle existed
 * in two places and the polygon in a third: hit-testing and the drag handles
 * still saw the bounding box, so a round pit could be grabbed by a corner it
 * did not have. Teaching outline() about circles leaves one description of
 * the shape that everything reads, which is what the rule above asks for.
 *
 * Shapes:
 *   rect     x, y, w, d, with optional corner radii r[4] and curved edges
 *   circle   bounding box w === d
 *   ellipse  bounding box w, d
 *
 * An edge can curve two ways, and both are kept because they are different
 * tools, not two spellings of one:
 *   cv[e]    a bow handle the user drags. Quadratic, feels right, no number.
 *   arc[e]   a true circular arc of a radius typed in inches. Wins over cv
 *            when set, because someone who typed 8 ft meant 8 ft.
 *
 * All units are INCHES. Feet appear only in the interface.
 */

/* Outward normal and along-edge direction, per edge, for a box wound
   clockwise from the top-left: top, right, bottom, left. */
export const NORMAL   = [[0, -1], [1, 0], [0, 1], [-1, 0]];
export const EDGE_DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]];

/* How finely a curve becomes a polygon. An inscribed polygon always reads a
   little short: at 180 segments the perimeter lands 0.005% under pi x d and
   the area 0.02% under pi r squared, so a $3,250 fire pit is under-quoted by
   about sixty cents. Measuring the drawn polygon rather than the ideal
   circle keeps the rule above exact, and exactness between the picture and
   the price is worth more than the sixty cents — which errs toward the
   customer anyway. */
export const CURVE_STEPS = 180;

export function isRound(it) {
  return it && (it.shape === "round" || it.shape === "circle" || it.shape === "ellipse");
}

export function corners(it) {
  const x0 = it.x, y0 = it.y, x1 = it.x + it.w, y1 = it.y + it.d;
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
}

/**
 * Corner radii, clamped so two on one edge cannot eat more than the edge.
 *
 * Capping each at half the short side first matters: subtracting the
 * overshoot in halves, which is the obvious way, never converges. One huge
 * radius just walks around the four edges shedding half its excess each
 * time and still comes out bigger than the patio.
 */
export function radii(it) {
  const cap = Math.min(it.w, it.d) / 2;
  const r = (it.r || [0, 0, 0, 0]).map(v => Math.max(0, Math.min(cap, v)));
  for (let e = 0; e < 4; e++) {
    const len = (e % 2 === 0) ? it.w : it.d;
    const a = e, b = (e + 1) % 4, sum = r[a] + r[b];
    if (sum > len) { const k = len / sum; r[a] *= k; r[b] *= k; }
  }
  return r;
}

/* Where edge e starts and ends once the corner radii have eaten into it. */
export function edgeEnds(it, e) {
  const c = corners(it), r = radii(it);
  const d0 = EDGE_DIR[e];
  return [[c[e][0] + d0[0] * r[e], c[e][1] + d0[1] * r[e]],
          [c[(e + 1) % 4][0] - d0[0] * r[(e + 1) % 4],
           c[(e + 1) % 4][1] - d0[1] * r[(e + 1) % 4]]];
}

export function arcCentre(it, i) {
  const c = corners(it), r = radii(it)[i];
  if (!r) return null;
  const dOut = EDGE_DIR[i], dIn = EDGE_DIR[(i + 3) % 4];
  return [c[i][0] + dOut[0] * r - dIn[0] * r, c[i][1] + dOut[1] * r - dIn[1] * r];
}

export function arcLen(it, i) { return radii(it)[i] * Math.PI / 2; }

/**
 * Points along a true circular arc from a to b, bulging toward `normal`.
 *
 * The radius is the one the user typed, so it is honoured where possible
 * and clamped where not: a radius smaller than half the chord describes no
 * arc that reaches both ends, and the nearest honest answer is the
 * semicircle. Clamping beats refusing — the shape stays live under the
 * finger while the number catches up.
 */
export function arcPoints(a, b, radius, normal, steps) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const chord = Math.hypot(dx, dy);
  if (chord < 1e-9) return [];
  const half = chord / 2;
  const R = Math.max(Math.abs(radius), half);
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

  /* Centre sits opposite the bulge, so the near side of the circle is the
     side the arc swells toward. */
  const off = Math.sqrt(Math.max(0, R * R - half * half));
  const sign = radius < 0 ? -1 : 1;
  const cen = [mid[0] - normal[0] * off * sign, mid[1] - normal[1] * off * sign];

  let a0 = Math.atan2(a[1] - cen[1], a[0] - cen[0]);
  let a1 = Math.atan2(b[1] - cen[1], b[0] - cen[0]);
  let da = a1 - a0;
  while (da > Math.PI) da -= 2 * Math.PI;
  while (da < -Math.PI) da += 2 * Math.PI;

  /* Segment count follows the sweep, not a constant: a gentle 2 ft arc does
     not need the same 180 points as a half circle, and a tight one must not
     get fewer. */
  const n = Math.max(6, Math.ceil(Math.abs(da) / (2 * Math.PI) * (steps || CURVE_STEPS)));
  const out = [];
  for (let k = 1; k < n; k++) {
    const t = a0 + da * (k / n);
    out.push([cen[0] + Math.cos(t) * R, cen[1] + Math.sin(t) * R]);
  }
  return out;
}

/** An ellipse (or circle) inscribed in the item's bounding box. */
export function ovalOutline(it, steps) {
  /* Floor of 48 because this count has two jobs. Measurement asks for
     CURVE_STEPS and gets the documented 0.02%; drawing asks for the same 22
     a bowed edge uses, and at 22 a fire pit is a visible dodecagon. */
  const n = Math.max(48, Math.ceil(steps || CURVE_STEPS));
  const rx = it.w / 2, ry = it.d / 2;
  const cx = it.x + rx, cy = it.y + ry;
  const pts = [];
  for (let k = 0; k < n; k++) {
    const t = (k / n) * 2 * Math.PI;
    pts.push([cx + Math.cos(t) * rx, cy + Math.sin(t) * ry]);
  }
  return pts;
}

/**
 * The closed polygon for any item. This is the single source of truth:
 * what is drawn, what is measured, and what is priced all read it.
 */
export function outline(it, steps) {
  if (isRound(it)) return ovalOutline(it, steps);

  steps = steps || 18;
  const c = corners(it), r = radii(it);
  const cv = it.cv || [0, 0, 0, 0];
  const arc = it.arc || [0, 0, 0, 0];
  const pts = [];

  for (let e = 0; e < 4; e++) {
    /* Corner e first: a quarter arc from the incoming edge to the outgoing. */
    if (r[e] > 0.5) {
      const cen = arcCentre(it, e);
      const dIn = EDGE_DIR[(e + 3) % 4], dOut = EDGE_DIR[e];
      const tIn  = [c[e][0] - dIn[0] * r[e],  c[e][1] - dIn[1] * r[e]];
      const tOut = [c[e][0] + dOut[0] * r[e], c[e][1] + dOut[1] * r[e]];
      let a0 = Math.atan2(tIn[1] - cen[1], tIn[0] - cen[0]);
      let a1 = Math.atan2(tOut[1] - cen[1], tOut[0] - cen[0]);
      let da = a1 - a0;
      while (da >  Math.PI) da -= 2 * Math.PI;
      while (da < -Math.PI) da += 2 * Math.PI;
      /* A quarter turn gets a quarter of the budget arcPoints would spend on
         a full one, so a corner and an arc of the same sweep land on the same
         number of points. A flat count here was the second way one circle got
         two areas: four radii at half the side describe a circle exactly, but
         at ten points a corner they measured 312.9 sq ft against the 314.1 of
         the same circle drawn as a circle. Same shape, 0.4% apart, and the
         rounder one was the cheaper quote. */
      const n = Math.max(6, Math.ceil((steps || 18) * 10 / 4));
      for (let k = 0; k <= n; k++) {
        const t = a0 + da * (k / n);
        pts.push([cen[0] + Math.cos(t) * r[e], cen[1] + Math.sin(t) * r[e]]);
      }
    } else {
      pts.push(c[e]);
    }

    /* Then edge e, between the tangent points. */
    for (const q of edgePoints(it, e, steps)) pts.push(q);
  }
  return pts;
}

/**
 * One edge, from tangent point to tangent point, including both ends.
 *
 * outline() builds the whole boundary from these, and the dimension printed
 * beside an edge measures this. Same points, so the figure on the drawing is
 * the figure that was drawn -- the rule this file exists to keep.
 */
export function edgePoints(it, e, steps) {
  steps = steps || 18;
  const ends = edgeEnds(it, e), a = ends[0], b = ends[1];
  const nm = NORMAL[e];
  const arc = (it.arc || [0, 0, 0, 0])[e] || 0;
  const cv = (it.cv || [0, 0, 0, 0])[e] || 0;

  if (Math.abs(arc) > 0.5) {
    /* A typed radius wins over a dragged bow: the number is the intent. */
    return [a, ...arcPoints(a, b, arc, nm, steps * 10), b];
  }
  if (Math.abs(cv) > 0.5) {
    const m = [(a[0] + b[0]) / 2 + nm[0] * 2 * cv, (a[1] + b[1]) / 2 + nm[1] * 2 * cv];
    const out = [a];
    for (let i = 1; i < steps; i++) {
      const t = i / steps, u = 1 - t;
      out.push([u * u * a[0] + 2 * u * t * m[0] + t * t * b[0],
                u * u * a[1] + 2 * u * t * m[1] + t * t * b[1]]);
    }
    out.push(b);
    return out;
  }
  return [a, b];
}

/** Length of an open run of points -- polyPerim without the closing leg. */
export function polylineLen(p) {
  let L = 0;
  for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i-1][0], p[i][1] - p[i-1][1]);
  return L;
}

/** The drawn length of edge e, in inches: straight, bowed or arced. */
export function edgeLength(it, e) {
  return polylineLen(edgePoints(it, e, CURVE_STEPS));
}

/**
 * The point halfway ALONG edge e, and its outward normal -- where a dimension
 * sits. Halfway along, not the middle element of the array: a straight edge is
 * two points, so the middle element is its far corner, which is where the
 * dimensions first landed.
 */
export function edgeMid(it, e) {
  const pts = edgePoints(it, e, 24);
  const half = polylineLen(pts) / 2;
  let run = 0;
  for (let i = 1; i < pts.length; i++) {
    const seg = Math.hypot(pts[i][0] - pts[i-1][0], pts[i][1] - pts[i-1][1]);
    if (run + seg >= half) {
      const t = seg ? (half - run) / seg : 0;
      return { pt: [pts[i-1][0] + (pts[i][0] - pts[i-1][0]) * t,
                    pts[i-1][1] + (pts[i][1] - pts[i-1][1]) * t],
               nm: NORMAL[e] };
    }
    run += seg;
  }
  return { pt: pts[pts.length - 1], nm: NORMAL[e] };
}

export function polyArea(p) {
  let a = 0;
  for (let i = 0, N = p.length; i < N; i++) {
    const q = p[(i + 1) % N];
    a += p[i][0] * q[1] - q[0] * p[i][1];
  }
  return Math.abs(a) / 2;
}

export function polyPerim(p) {
  let L = 0;
  for (let i = 0, N = p.length; i < N; i++) {
    const q = p[(i + 1) % N];
    L += Math.hypot(q[0] - p[i][0], q[1] - p[i][1]);
  }
  return L;
}

/* The two numbers the quote is built from, in feet, always from the drawn
   polygon and never from a formula that could drift away from it. */
export const sqftOf = it => polyArea(outline(it, CURVE_STEPS)) / 144;
export const perimFtOf = it => polyPerim(outline(it, CURVE_STEPS)) / 12;

export function curved(it) {
  if (isRound(it)) return true;
  return !!((it.cv  && it.cv.some(v => Math.abs(v) > 0.5)) ||
            (it.arc && it.arc.some(v => Math.abs(v) > 0.5)) ||
            (it.r   && it.r.some(v => v > 0.5)));
}

/**
 * Is a point inside the shape? Ray casting over the same polygon again.
 *
 * The planner used to answer this with the bounding box, which is right for a
 * rectangle and wrong for everything else this module can now draw: a circle
 * could be picked up by a corner it does not have, and the gap between a bowed
 * edge and its box belonged to the shape behind it.
 */
export function pointInPolygon(pt, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1];
    const xj = poly[j][0], yj = poly[j][1];
    if ((yi > pt[1]) !== (yj > pt[1]) &&
        pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

export function hitShape(it, x, y) {
  /* Cheap box test first: it rejects most items without flattening anything,
     and no point outside the box is ever inside the shape. */
  if (x < it.x || x > it.x + it.w || y < it.y || y > it.y + it.d) return false;
  return pointInPolygon([x, y], outline(it, 36));
}

/**
 * EAGLEBUILT AI — COMBINING SHAPES
 *
 * Union of overlapping areas, and cut-outs subtracted from them, measured
 * exactly.
 *
 * WHY THERE IS NO CLIPPING LIBRARY HERE. The obvious move is to pull in
 * polygon-clipping and ask it for the merged outline. That outline is a thing
 * this planner does not actually need: it draws the members straight onto one
 * canvas path, where the winding rule does the union for free, and it only
 * needs two NUMBERS out of the geometry -- square feet and linear feet. Both
 * fall out of the boundary without ever assembling it into rings.
 *
 * The trick is Green's theorem: the area inside a closed boundary is a sum
 * over its directed edges, and the sum does not care what order you visit
 * them in. So instead of building the merged ring, this file works out which
 * pieces of the members' edges survive on the outside of the merge, and adds
 * those up. Cheaper, far less code, and nothing to go wrong in the part that
 * is hardest to get right.
 *
 * The method, in full:
 *   1. Orient every member the same way; cut-outs get reversed, so a cut is a
 *      hole rather than a second slab.
 *   2. Split every edge wherever it crosses, or lies along, another member's
 *      edge. After this each piece is wholly in or wholly out.
 *   3. Keep a piece if it is on the outside of the finished shape: an added
 *      piece buried inside another added area is gone, and so is one inside a
 *      cut-out; a cut-out's own edge only exists where it bites into
 *      something.
 *   4. Drop pieces that cancel. Two slabs butted flush share an edge that is
 *      not an edge of the merged shape at all -- each is on the other's
 *      boundary rather than inside it, so step 3 keeps both, and only this
 *      step notices they run in opposite directions and removes the pair.
 *   5. Area by Green's theorem over what is left; perimeter by adding up
 *      their lengths.
 *
 * Inches throughout. Every function takes plain [[x,y],...] rings, which is
 * what outline() in yard-geometry already produces, so a bowed edge or a
 * circle combines like anything else without this file knowing they exist.
 */

const EPS = 1e-7;

const cross = (ox, oy, ax, ay, bx, by) =>
  (ax - ox) * (by - oy) - (ay - oy) * (bx - ox);

/** Twice the signed area. Positive and negative just have to disagree. */
export function signedArea2(pts) {
  let s = 0;
  for (let i = 0, n = pts.length; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s;
}

/** Same ring, wound the way asked for. */
export function orient(pts, positive) {
  const s = signedArea2(pts);
  return (s < 0) === !!positive ? pts.slice().reverse() : pts.slice();
}

/**
 * Where a point sits relative to a ring: "in", "out", or "on" the edge.
 *
 * "on" is kept separate on purpose. Everything downstream turns on the
 * difference between a piece of edge buried INSIDE a neighbour and one lying
 * ALONG it, and a plain inside/outside test cannot tell those apart.
 */
export function classify(pt, pts) {
  const [x, y] = pt;
  let inside = false;
  for (let i = 0, n = pts.length; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const minx = Math.min(a[0], b[0]), maxx = Math.max(a[0], b[0]);
    const miny = Math.min(a[1], b[1]), maxy = Math.max(a[1], b[1]);
    if (x >= minx - EPS && x <= maxx + EPS && y >= miny - EPS && y <= maxy + EPS
        && Math.abs(cross(a[0], a[1], b[0], b[1], x, y)) <= EPS * (1 + Math.abs(x) + Math.abs(y))) {
      return "on";
    }
    if ((a[1] > y) !== (b[1] > y)) {
      const t = (y - a[1]) / (b[1] - a[1]);
      if (x < a[0] + t * (b[0] - a[0])) inside = !inside;
    }
  }
  return inside ? "in" : "out";
}

/** Strictly inside: on the edge does not count. */
export const isInside = (pt, pts) => classify(pt, pts) === "in";

/**
 * Points along segment a where it meets segment b, as fractions of a.
 * Collinear overlaps return the other segment's ends projected onto a, which
 * is what lets two slabs butted flush split at the right places.
 */
function meetings(a0, a1, b0, b1) {
  const out = [];
  const rx = a1[0] - a0[0], ry = a1[1] - a0[1];
  const sx = b1[0] - b0[0], sy = b1[1] - b0[1];
  const d = rx * sy - ry * sx;
  const qpx = b0[0] - a0[0], qpy = b0[1] - a0[1];
  if (Math.abs(d) > EPS) {
    const t = (qpx * sy - qpy * sx) / d;
    const u = (qpx * ry - qpy * rx) / d;
    if (t > EPS && t < 1 - EPS && u > -EPS && u < 1 + EPS) out.push(t);
    return out;
  }
  if (Math.abs(qpx * ry - qpy * rx) > EPS * (1 + Math.abs(rx) + Math.abs(ry))) return out;
  const len2 = rx * rx + ry * ry;
  if (len2 < EPS) return out;
  for (const p of [b0, b1]) {
    const t = ((p[0] - a0[0]) * rx + (p[1] - a0[1]) * ry) / len2;
    if (t > EPS && t < 1 - EPS) out.push(t);
  }
  return out;
}

/** Every member's edges, cut at each place another member touches them. */
function splitAll(rings) {
  const pieces = [];
  rings.forEach((ring, mi) => {
    for (let i = 0, n = ring.length; i < n; i++) {
      const a = ring[i], b = ring[(i + 1) % n];
      if (Math.abs(a[0] - b[0]) < EPS && Math.abs(a[1] - b[1]) < EPS) continue;
      let ts = [0, 1];
      rings.forEach((other, oi) => {
        if (oi === mi) return;
        for (let j = 0, m = other.length; j < m; j++) {
          for (const t of meetings(a, b, other[j], other[(j + 1) % m])) ts.push(t);
        }
      });
      ts.sort((p, q) => p - q);
      for (let k = 1; k < ts.length; k++) {
        if (ts[k] - ts[k - 1] < 1e-9) continue;
        const f = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        pieces.push({ mi, a: f(ts[k - 1]), b: f(ts[k]) });
      }
    }
  });
  return pieces;
}

const key = p => Math.round(p[0] * 1e6) + ":" + Math.round(p[1] * 1e6);

/**
 * The outside edge of a set of areas merged together.
 *
 * members: [{ pts, op }] where op is "add" (default) or "cut".
 * Returns the surviving directed pieces; area and perimeter read from these,
 * so the two can never disagree about the same shape.
 */
export function boundaryOf(members) {
  const adds = [], cuts = [];
  const rings = members.map(m => {
    const positive = m.op !== "cut";
    const ring = orient(m.pts, positive);
    (positive ? adds : cuts).push(ring);
    return ring;
  });
  if (!adds.length) return [];

  const kept = [];
  for (const piece of splitAll(rings)) {
    const mid = [(piece.a[0] + piece.b[0]) / 2, (piece.a[1] + piece.b[1]) / 2];
    const ring = rings[piece.mi];
    const isCut = members[piece.mi].op === "cut";
    /* An added edge survives unless something swallowed it: another slab it
       sits inside, or a cut-out that removed it. A cut-out's edge is only
       real where it actually bit into a slab. */
    const buried = adds.some(r => r !== ring && isInside(mid, r));
    const removed = cuts.some(r => r !== ring && isInside(mid, r));
    if (isCut) {
      if (!adds.some(r => isInside(mid, r)) || removed) continue;
    } else if (buried || removed) continue;
    kept.push(piece);
  }

  /* Two slabs butted flush share an edge that belongs to neither's outside.
     Each lies ALONG the other rather than inside it, so the test above keeps
     both; they run opposite ways and cancel here. An exact duplicate -- a
     cut-out laid flush against a slab's edge -- collapses to one instead. */
  const seen = new Map();
  for (const piece of kept) {
    const f = key(piece.a) + "|" + key(piece.b);
    const r = key(piece.b) + "|" + key(piece.a);
    if (seen.has(r)) { seen.delete(r); continue; }
    if (seen.has(f)) continue;
    seen.set(f, piece);
  }
  return [...seen.values()];
}

/** Square inches enclosed, by Green's theorem over the surviving edges. */
export function regionArea(members) {
  let s = 0;
  for (const p of boundaryOf(members)) s += p.a[0] * p.b[1] - p.b[0] * p.a[1];
  return Math.abs(s) / 2;
}

/** Inches around the outside, cut-outs included -- they get edged too. */
export function regionPerim(members) {
  let s = 0;
  for (const p of boundaryOf(members)) {
    s += Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]);
  }
  return s;
}

/** Inside the merged shape: in at least one slab, and in no cut-out. */
export function pointInRegion(pt, members) {
  let hit = false;
  for (const m of members) {
    if (m.op === "cut") { if (isInside(pt, m.pts)) return false; }
    else if (classify(pt, m.pts) !== "out") hit = true;
  }
  return hit;
}

/**
 * Do these two rings share any ground?
 *
 * Touching is not overlapping. Two slabs laid edge to edge are one pour and
 * one quote, so this says yes when they share an edge, but a shape merely
 * passing within a hair of another is left alone.
 */
export function overlaps(a, b) {
  for (const p of a) if (classify(p, b) !== "out") return true;
  for (const p of b) if (classify(p, a) !== "out") return true;
  for (let i = 0, n = a.length; i < n; i++) {
    for (let j = 0, m = b.length; j < m; j++) {
      if (meetings(a[i], a[(i + 1) % n], b[j], b[(j + 1) % m]).length) return true;
    }
  }
  return false;
}

/**
 * Split items into the groups that get poured together.
 *
 * `same` decides whether two items could be one pour at all -- a paver patio
 * and a concrete one touching are still two jobs. Cut-outs join whatever they
 * bite into. Grouping is by overlap rather than by anything the user has to
 * click, because two slabs in the same place ARE one slab: before this, the
 * overlap was measured twice and charged for twice.
 */
export function groupItems(items, ringOf, same) {
  const rings = items.map(ringOf);
  const addIx = [], cutIx = [];
  items.forEach((it, i) => (it.op === "cut" ? cutIx : addIx).push(i));

  /* ONLY SLABS ARE JOINED TO EACH OTHER. Letting a cut-out join whatever it
     touched, and then relying on the same union-find as the slabs, made it a
     bridge: one cut-out laid across a concrete patio and a paver patio put
     all three in one group, and the group is quoted on a single material --
     so the pavers came out as stamped concrete and lost their own line.
     Slabs decide amongst themselves whether they are one pour; cut-outs are
     attached afterwards and join nothing together. */
  const parent = new Map(addIx.map(i => [i, i]));
  const find = i => {
    let r = i;
    while (parent.get(r) !== r) r = parent.get(r);
    while (parent.get(i) !== r) { const nx = parent.get(i); parent.set(i, r); i = nx; }
    return r;
  };
  for (let a = 0; a < addIx.length; a++) {
    for (let b = a + 1; b < addIx.length; b++) {
      const i = addIx[a], j = addIx[b];
      if (!same(items[i], items[j])) continue;
      if (!overlaps(rings[i], rings[j])) continue;
      const ri = find(i), rj = find(j);
      if (ri !== rj) parent.set(ri, rj);
    }
  }
  const byRoot = new Map();
  for (const i of addIx) {
    const r = find(i);
    if (!byRoot.has(r)) byRoot.set(r, []);
    byRoot.get(r).push(i);
  }
  const out = [...byRoot.values()];

  /* A cut-out belongs to every group it bites, and takes ground from each.
     One laid across two separate patios really does cut both. A cut-out that
     bit nothing joins no group at all -- it is a mistake on the drawing, and
     it should not become a quote line. */
  for (const c of cutIx) {
    for (const g of out) {
      if (g.some(i => overlaps(rings[c], rings[i]))) g.push(c);
    }
  }
  return out;
}

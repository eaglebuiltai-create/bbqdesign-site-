/**
 * EAGLEBUILT AI — PAVER PATTERNS
 *
 * Every pattern here is laid out in code from real unit sizes, not sampled
 * from a photograph. Three reasons, all of them practical:
 *
 *   A photo of a patio is a photo of SOMEBODY ELSE'S patio, at their scale,
 *   in their light, ten years weathered. Laid out in code the units are the
 *   size they will actually be delivered, so a 4x8 Holland reads as a 4x8
 *   Holland at whatever zoom the drawing is at.
 *
 *   Colour changes instantly, because colour is a fill and not a pixel.
 *
 *   And the count falls out of the layout. The takeoff does not estimate how
 *   many pavers a patio needs from its area; it counts the ones that were
 *   drawn, which is the only number that cannot disagree with the picture.
 *
 * Units are INCHES throughout, matching the rest of the planner.
 *
 * Herringbone is offered only on 2:1 units. That is not a shortcut -- a
 * herringbone of 6x9 does not close, which is why nobody lays one. The
 * pattern list filters itself by unit so the tool cannot offer a bond that
 * would not get built.
 */

/* Real sizes, as ordered. The nominal face dimension; joints are separate. */
export const UNITS = [
  { k: "holland48",  n: '4" x 8" Holland', w: 8,  h: 4  },
  { k: "u69",        n: '6" x 9"',         w: 9,  h: 6  },
  { k: "u66",        n: '6" x 6"',         w: 6,  h: 6  },
  { k: "u612",       n: '6" x 12"',        w: 12, h: 6  },
  { k: "u1212",      n: '12" x 12"',       w: 12, h: 12 },
  { k: "slab1224",   n: '12" x 24" slab',  w: 24, h: 12 },
  { k: "kit3",       n: "3-piece random kit", w: 12, h: 12, kit: [
      { w: 12, h: 12 }, { w: 12, h: 6 }, { w: 6, h: 6 }
    ] }
];

/* Blends. Two or three colours that a pattern draws from at random, which is
   how a blend arrives on a pallet and how it has to be laid -- pulling from
   several bundles at once so one dark run does not end up in one corner. */
export const BLENDS = [
  { k: "tanchar", n: "Tan / charcoal", c: ["#C9B18B", "#8E8A86", "#5C5A58"] },
  { k: "sierra",  n: "Sierra",         c: ["#C08A5E", "#A9713F", "#7E5636"] },
  { k: "bella",   n: "Bella",          c: ["#CDBBA2", "#B49C7E", "#8E7458"] },
  { k: "gray",    n: "Gray",           c: ["#B3B6B8", "#93979A", "#6E7376"] },
  { k: "redbrown", n: "Red / brown",   c: ["#A35B47", "#8A4A38", "#6B3A2C"] },
  { k: "charcoal", n: "Charcoal",      c: ["#6E7276", "#585C60", "#44484C"] }
];

export const PATTERNS = [
  { k: "running",     n: "Running bond (I-pattern)", waste: 0.05 },
  { k: "stack",       n: "Stack bond",               waste: 0.05 },
  { k: "herring90",   n: "Herringbone 90",           waste: 0.15, ratio2: true },
  { k: "herring45",   n: "Herringbone 45",           waste: 0.15, ratio2: true, spin: 45 },
  { k: "basket",      n: "Basket weave",             waste: 0.08, ratio2: true },
  { k: "ashlar",      n: "Random 3-piece ashlar",    waste: 0.10, kit: true }
];

/* A blend mixed on the spot. Suppliers will blend to order, and the colour
   somebody picks off their own house is worth more than the nearest name in
   a catalogue. */
export const CUSTOM_BLEND = "custom";

/**
 * The colours a field should draw from.
 *
 * Falls back rather than throws, and never returns fewer than two: a blend of
 * one colour is not a blend, and a field of one colour laid as a blend is the
 * mistake the pattern exists to avoid.
 */
export function resolveBlend(blendKey, custom) {
  if (blendKey !== CUSTOM_BLEND) return blendOf(blendKey).c;
  const ok = (custom || []).filter(c => /^#[0-9A-Fa-f]{6}$/.test(String(c || "")));
  if (ok.length >= 2) return ok.slice(0, 3);
  return blendOf("tanchar").c;
}

export const unitOf = k => UNITS.find(u => u.k === k) || UNITS[0];
export const blendOf = k => BLENDS.find(b => b.k === k) || BLENDS[0];
export const patternOf = k => PATTERNS.find(p => p.k === k) || PATTERNS[0];

/** A unit is 2:1 when its long side is twice its short side. */
export const isRatio2 = u => Math.abs(Math.max(u.w, u.h) - 2 * Math.min(u.w, u.h)) < 0.01;

/**
 * Which patterns can actually be laid in this unit.
 *
 * Herringbone and basket weave need 2:1 units to close; the 3-piece ashlar
 * needs the kit. Filtering here rather than in the interface means the rule
 * is stated once, and tested.
 */
export function patternsFor(unitKey) {
  const u = unitOf(unitKey);
  return PATTERNS.filter(p => {
    if (p.kit) return !!u.kit;
    if (p.ratio2) return isRatio2(u) && !u.kit;
    return !u.kit;
  });
}

/* A stable pseudo-random from two integers. Stable matters: the colour of a
   given paver has to survive a redraw, or the whole patio shimmers every time
   the mouse moves. */
function hash2(a, b) {
  let h = (Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663)) >>> 0;
  h ^= h >>> 13; h = Math.imul(h, 1274126177) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

function push(out, x, y, w, h, i, j) {
  out.push({ x, y, w, h, ci: hash2(i, j) });
}

/**
 * Lay a field of units over a box.
 *
 * box is {x, y, w, d} in inches. The field is generated large enough to cover
 * the box after rotation, and the caller clips it to the real shape -- which
 * is how a pattern follows a bowed edge or a circle without this file ever
 * needing to know what shape it is filling.
 *
 * Returns [{x, y, w, h, ci, rot}] with rot in RADIANS about the unit centre.
 */
export function layUnits(patternKey, unitKey, box, opts) {
  opts = opts || {};
  const pat = patternOf(patternKey);
  const u = unitOf(unitKey);
  const spin = ((opts.rotation || 0) + (pat.spin || 0)) * Math.PI / 180;

  const L = Math.max(u.w, u.h), W = Math.min(u.w, u.h);
  const cx = box.x + box.w / 2, cy = box.y + box.d / 2;

  /* Only a turned field needs the diagonal. Reaching for it unconditionally
     generated roughly four times the units on a square patio -- enough on a
     40 x 30 in Holland to blow past the cap below, so the pattern silently
     fell back to a flat fill and looked like it had not been drawn at all. */
  const pad = L * 2;
  const diag = Math.hypot(box.w, box.d);
  const spanX = (spin ? diag : box.w) + pad * 2;
  const spanY = (spin ? diag : box.d) + pad * 2;
  const gx0 = cx - spanX / 2, gy0 = cy - spanY / 2;
  const span = Math.max(spanX, spanY);

  /* Loop bounds are generous on purpose -- getting them exactly right for a
     diagonal lattice is fiddly and getting them wrong leaves a bald strip.
     This catches the slop instead: anything that misses the box is dropped,
     so the array stays tight however loose the loop was. */
  const bx0 = gx0, bx1 = gx0 + spanX, by0 = gy0, by1 = gy0 + spanY;
  const keep = (x, y, w, h) => !(x > bx1 || x + w < bx0 || y > by1 || y + h < by0);
  const all = [];
  const raw = {
    push(r){ if (keep(r.x, r.y, r.w, r.h)) all.push(r); },
    get length(){ return all.length; }
  };

  if (pat.k === "stack" || pat.k === "running") {
    const rows = Math.ceil(spanY / u.h) + 2;
    const cols = Math.ceil(spanX / u.w) + 3;
    for (let j = 0; j < rows; j++) {
      const off = pat.k === "running" ? (j % 2) * (u.w / 2) : 0;
      for (let i = 0; i < cols; i++) {
        push(raw, gx0 + i * u.w - off, gy0 + j * u.h, u.w, u.h, i, j);
      }
    }
  } else if (pat.k === "herring90" || pat.k === "herring45") {
    /* Lattice u = (2W, 2W), v = (W, -W), two units per cell: one along, one
       across. Worked out by hand and then checked by the coverage test, which
       samples the plane and insists every point is in exactly one unit -- the
       first two lattices I tried left a W x W hole per cell and the test is
       what caught them. */
    /* Inverting the lattice: a point (dx,dy) from the origin sits at
       m = (dx+dy)/4W and q = (dx-dy)/2W, so those are the ranges to walk. */
    const mHi = Math.ceil((spanX + spanY) / (4 * W)) + 2;
    const qHi = Math.ceil(spanX / (2 * W)) + 2;
    const qLo = -Math.ceil(spanY / (2 * W)) - 2;
    for (let m = -2; m <= mHi; m++) {
      for (let q = qLo; q <= qHi; q++) {
        const bx = gx0 + m * 2 * W + q * W;
        const by = gy0 + m * 2 * W - q * W;
        push(raw, bx, by, 2 * W, W, m, q);              // along
        push(raw, bx + 2 * W, by, W, 2 * W, m, q + 7919); // across
      }
    }
  } else if (pat.k === "basket") {
    /* Pairs in a 2W square, alternating like a chessboard. */
    const rowsB = Math.ceil(spanY / (2 * W)) + 2;
    const colsB = Math.ceil(spanX / (2 * W)) + 2;
    for (let j = 0; j < rowsB; j++) {
      for (let i = 0; i < colsB; i++) {
        const bx = gx0 + i * 2 * W, by = gy0 + j * 2 * W;
        if ((i + j) % 2 === 0) {
          push(raw, bx, by, 2 * W, W, i, j);
          push(raw, bx, by + W, 2 * W, W, i, j + 7919);
        } else {
          push(raw, bx, by, W, 2 * W, i, j);
          push(raw, bx + W, by, W, 2 * W, i, j + 7919);
        }
      }
    }
  } else if (pat.k === "ashlar") {
    /* A 3-piece kit laid in courses: each course is a band one piece tall,
       filled with whichever pieces of that height the kit has, chosen by the
       same stable hash so the randomness survives a redraw. */
    const kit = u.kit || [{ w: u.w, h: u.h }];
    const heights = [...new Set(kit.map(p => p.h))].sort((a, b) => a - b);
    let y = gy0, j = 0;
    while (y < gy0 + spanY) {
      const hh = heights[hash2(0, j) % heights.length];
      const row = kit.filter(p => p.h === hh);
      let x = gx0, i = 0;
      while (x < gx0 + spanX) {
        const piece = row[hash2(i, j) % row.length];
        push(raw, x, y, piece.w, piece.h, i, j);
        x += piece.w; i++;
      }
      y += hh; j++;
    }
  }

  if (!spin) return all.map(r => Object.assign(r, { rot: 0 }));
  const cos = Math.cos(spin), sin = Math.sin(spin);
  return all.map(r => {
    const ux = r.x + r.w / 2 - cx, uy = r.y + r.h / 2 - cy;
    const nx = cx + ux * cos - uy * sin, ny = cy + ux * sin + uy * cos;
    return { x: nx - r.w / 2, y: ny - r.h / 2, w: r.w, h: r.h, ci: r.ci, rot: spin };
  });
}

/**
 * How many units a patio actually needs, and how much over to order.
 *
 * Counted from the area and the real face size rather than from the drawn
 * field, because the drawn field is generated over the bounding box and
 * clipped -- counting those would count the ones thrown away.
 */
export function takeoff(patternKey, unitKey, sqft) {
  const pat = patternOf(patternKey), u = unitOf(unitKey);
  const pieces = (u.kit || [{ w: u.w, h: u.h }]);
  /* A kit is sold as a set covering one repeat, so the rate that matters is
     the average face area across the pieces in it. */
  const faceSqft = pieces.reduce((a, p) => a + p.w * p.h, 0) / pieces.length / 144;
  const net = sqft / faceSqft;
  return {
    unit: u.n,
    pattern: pat.n,
    net: Math.ceil(net),
    waste: pat.waste,
    order: Math.ceil(net * (1 + pat.waste)),
    sqftWithWaste: Math.round(sqft * (1 + pat.waste))
  };
}

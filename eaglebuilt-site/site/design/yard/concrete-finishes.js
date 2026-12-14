/**
 * EAGLEBUILT AI — CONCRETE FINISHES
 *
 * The stamp patterns are generated the same way the paver bonds are, and for
 * the same reason: a stamped patio drawn from a photograph is a picture of
 * somebody else's slab, at their scale, in their colour. Generated, an ashlar
 * slate reads as ashlar slate at any zoom and recolours instantly.
 *
 * Inches throughout.
 *
 * On colour. A stamped slab usually carries two: an INTEGRAL colour mixed
 * through the concrete, which is what you see on the high spots and what a
 * chip exposes, and a RELEASE colour broadcast on the mat, which stays in the
 * joints and low spots and is what gives the thing depth. One colour means
 * release over grey. That is not a cosmetic distinction -- it is the
 * difference between John's "1 colour" and "2 colour" stamped rates.
 */

/* Where each finish gets its price. Everything maps onto a rate John has
   already proven on a job rather than getting a number of its own invented
   for it.
     broom, trowel, salt  standard grey flatwork -- the same pour, the same
                          crew, a different final pass, so all three sit on
                          the broom rate
     aggregate            the existing hand-seed add, because that is what a
                          seeded finish is
     stamped              John's stamped rate, 1 or 2 colour
   TROWEL AND SALT CARRY AN EXTRA PASS, at $2/sq ft over broom (John,
   2026-12-14). A steel trowel is more passes and a salt finish is a
   broadcast and a wash, so neither is the same labour as a broom slab.
   THIS REVERSES AN EARLIER RULING. The note on RATE.finish said "Salt
   finish is standard pricing and adds nothing" (John, 2026-09-06/07); he
   changed it on 2026-12-14 and priced the trowel the same way. Kept here
   so the September note is not re-applied by someone reading it alone. */
export const FINISHES = [
  { k: "broom",     n: "Broom",                 rate: "broom" },
  { k: "trowel",    n: "Smooth / steel trowel", rate: "broom", extraPass: true },
  { k: "salt",      n: "Salt finish",           rate: "broom", extraPass: true },
  { k: "aggregate", n: "Exposed aggregate",     rate: "broom", seeded: true },
  { k: "stamped",   n: "Stamped",               rate: "stamped", stamped: true }
];

export const STAMPS = [
  { k: "ashlar",    n: "Ashlar slate" },
  { k: "random",    n: "Random stone" },
  { k: "cobble",    n: "Cobblestone" },
  { k: "plank",     n: "Wood plank" },
  { k: "fan",       n: "European fan" }
];

/* Eight, which is the range a supplier actually stocks rather than a colour
   wheel. Named the way they are ordered. */
export const CONCRETE_COLOURS = [
  { k: "grey",     n: "Natural grey", c: "#9EA2A5" },
  { k: "sandstone", n: "Sandstone",   c: "#C6B291" },
  { k: "buff",     n: "Buff",         c: "#CBB68C" },
  { k: "adobe",    n: "Adobe",        c: "#B98C68" },
  { k: "terra",    n: "Terra cotta",  c: "#AD6A4E" },
  { k: "slate",    n: "Slate",        c: "#7B8186" },
  { k: "charcoal", n: "Charcoal",     c: "#5E6366" },
  { k: "walnut",   n: "Walnut",       c: "#7A5B43" }
];

export const finishOf = k => FINISHES.find(f => f.k === k) || FINISHES[0];
export const stampOf = k => STAMPS.find(s => s.k === k) || STAMPS[0];
export const colourOf = k => CONCRETE_COLOURS.find(c => c.k === k) || CONCRETE_COLOURS[0];

/** Does this finish carry a stamp mat, and so a stamp pattern to choose? */
export const isStamped = k => !!finishOf(k).stamped;

function hash2(a, b) {
  let h = (Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663)) >>> 0;
  h ^= h >>> 13; h = Math.imul(h, 1274126177) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}
/* A stable number in [0,1) for a lattice point. */
const rnd = (a, b, salt) => hash2(a * 2654435761 + (salt || 0), b) / 4294967296;

/**
 * Jittered lattice vertex. Neighbouring cells read the SAME vertex, so the
 * cells share corners and the result tiles with no gaps -- which is what
 * makes a random stone look laid rather than scattered.
 */
function vertex(i, j, step, amp, salt) {
  return [i * step + (rnd(i, j, salt) - 0.5) * amp,
          j * step + (rnd(i, j, (salt || 0) + 101) - 0.5) * amp];
}

const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

/**
 * The cells of a stamp pattern over a box.
 *
 * Returns [{ pts, ci }] where pts is a closed polygon in inches and ci is a
 * stable index for shading, so a given stone keeps its tone across a redraw.
 * The caller clips to the real shape, which is how this file stays ignorant
 * of bowed edges and circles.
 */
export function stampCells(stampKey, box, opts) {
  opts = opts || {};
  const out = [];
  const pad = 36;
  const x0 = box.x - pad, y0 = box.y - pad;
  const w = box.w + pad * 2, h = box.d + pad * 2;
  const key = (STAMPS.find(s => s.k === stampKey) || STAMPS[0]).k;

  if (key === "ashlar") {
    /* Courses of varied height, each cut into varied widths. A slate ashlar
       is laid to a course line even though no two stones match. */
    const heights = [12, 18, 24];
    const widths = [18, 24, 30, 36];
    let y = y0, j = 0;
    while (y < y0 + h) {
      const hh = heights[hash2(0, j) % heights.length];
      let x = x0, i = 0;
      while (x < x0 + w) {
        const ww = widths[hash2(i, j) % widths.length];
        out.push({ pts: rect(x, y, ww, hh), ci: hash2(i, j + 7) });
        x += ww; i++;
      }
      y += hh; j++;
    }
  } else if (key === "random") {
    /* A jittered lattice. Cells share their corners, so the stones fit each
       other exactly the way cut flagstone does. */
    const step = 22, amp = 11;
    const cols = Math.ceil(w / step) + 2, rows = Math.ceil(h / step) + 2;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const a = vertex(i, j, step, amp, 1), b = vertex(i + 1, j, step, amp, 1);
        const c = vertex(i + 1, j + 1, step, amp, 1), d = vertex(i, j + 1, step, amp, 1);
        out.push({
          pts: [a, b, c, d].map(p => [p[0] + x0, p[1] + y0]),
          ci: hash2(i, j + 23)
        });
      }
    }
  } else if (key === "cobble") {
    /* Small setts, near square, nudged off the line. Cobble is never true. */
    const step = 5, amp = 1.4;
    const cols = Math.ceil(w / step) + 2, rows = Math.ceil(h / step) + 2;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const a = vertex(i, j, step, amp, 5), b = vertex(i + 1, j, step, amp, 5);
        const c = vertex(i + 1, j + 1, step, amp, 5), d = vertex(i, j + 1, step, amp, 5);
        out.push({
          pts: [a, b, c, d].map(p => [p[0] + x0, p[1] + y0]),
          ci: hash2(i, j + 41)
        });
      }
    }
  } else if (key === "plank") {
    /* Boards, 6 x 48, broken joint. Real planks never start flush. */
    const bw = 48, bh = 6;
    const rows = Math.ceil(h / bh) + 2;
    for (let j = 0; j < rows; j++) {
      const off = (hash2(0, j) % 4) * (bw / 4);
      const cols = Math.ceil(w / bw) + 2;
      for (let i = 0; i < cols; i++) {
        out.push({ pts: rect(x0 + i * bw - off, y0 + j * bh, bw, bh), ci: hash2(i, j + 59) });
      }
    }
  } else if (key === "fan") {
    /* European fan: repeating half-round motifs, each three rings of wedges.
       Laid in offset rows the way the mats come. */
    const R = 24, rings = 3, wedges = 7;
    const rowsF = Math.ceil(h / R) + 2, colsF = Math.ceil(w / (R * 2)) + 2;
    for (let j = 0; j < rowsF; j++) {
      for (let i = 0; i < colsF; i++) {
        const cx = x0 + i * R * 2 + (j % 2) * R, cy = y0 + j * R;
        for (let r = 0; r < rings; r++) {
          const r0 = R * r / rings, r1 = R * (r + 1) / rings;
          for (let k = 0; k < wedges; k++) {
            const a0 = Math.PI * k / wedges, a1 = Math.PI * (k + 1) / wedges;
            out.push({
              pts: [
                [cx + Math.cos(a0) * r0, cy + Math.sin(a0) * r0],
                [cx + Math.cos(a0) * r1, cy + Math.sin(a0) * r1],
                [cx + Math.cos(a1) * r1, cy + Math.sin(a1) * r1],
                [cx + Math.cos(a1) * r0, cy + Math.sin(a1) * r0]
              ],
              ci: hash2(i * 31 + k, j * 17 + r)
            });
          }
        }
      }
    }
  }
  return out;
}

/* Shift a hex colour's lightness. Release colour is the same family darker,
   and the high spots of a stamp are the same family lighter -- shading from
   one number beats asking anyone to pick three that go together. */
export function shade(hex, amount) {
  const m = /^#([0-9A-Fa-f]{6})$/.exec(String(hex || ""));
  if (!m) return "#9EA2A5";
  const n = parseInt(m[1], 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => {
    const out = amount >= 0 ? v + (255 - v) * amount : v * (1 + amount);
    return Math.max(0, Math.min(255, Math.round(out)));
  });
  return "#" + ch.map(v => v.toString(16).padStart(2, "0")).join("");
}

/**
 * The two colours a slab is actually finished in.
 *
 * One colour is release over grey. Two is an integral body with a darker
 * release worked into the joints. The caller fills with `body` and lines the
 * joints with `release`.
 */
/**
 * What the slab is actually coloured, given the finish and the choice.
 *
 * stamped defaults true because that is where the one/two colour question
 * belongs: a mat is what puts release anywhere.
 *   stamped, 1 colour   release over grey -- the body stays grey on purpose
 *   stamped, 2 colour   integral body with release worked into it
 *   not stamped         no mat, so no release coat: the colour IS the body,
 *                       all the way through, and release is only the tone
 *                       the broom drag marks are drawn in.
 * A non-stamped pour in natural grey is just grey and carries no integral
 * charge; any other colour is pigment in the mix (John, $5/sq ft,
 * 2026-12-14), which is why integral is read off the colour there rather
 * than off a separate switch.
 */
export function slabColours(colourKey, twoColour, stamped) {
  const base = colourOf(colourKey).c;
  if (stamped === false) {
    return { body: base, release: shade(base, -0.25),
             integral: colourKey !== "grey" && !!colourKey };
  }
  if (!twoColour) {
    return { body: colourOf("grey").c, release: shade(base, -0.25), integral: false };
  }
  return { body: base, release: shade(base, -0.38), integral: true };
}

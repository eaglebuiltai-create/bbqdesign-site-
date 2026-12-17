/**
 * EAGLEBUILT AI — MEASURE YOUR YARD: geometry and export
 *
 * Pure functions, no DOM, so the page, the Worker and the tests all read the
 * same numbers. Units: FEET everywhere in this file, with y pointing DOWN as
 * it does on screen; the DXF writer flips it, because CAD has y pointing up.
 * (The yard designer works in inches; yardPrefill converts at the border.)
 *
 * Nothing here knows about an address. A plan carries the outline, the area,
 * the project type and a date, and no place name or coordinates: what leaves
 * the page in a PDF or DXF must not be able to identify a house on its own.
 */

export const FT_PER_M = 3.280839895;
export const M_PER_DEG_LAT = 111320;

/** The note every plan carries. The first is the wording John specified. */
export const NOTE_AERIAL = "Drawn from aerial imagery — verify on site.";
export const NOTE_MANUAL = "Dimensions entered by the customer, not measured — verify on site.";

/** Slope is a LABEL, never an input to a price. The cut-offs are a judgment
 *  call, kept in one place so they can be changed in one place. */
export const SLOPE_FLAT_MAX_PCT = 3;
export const SLOPE_MILD_MAX_PCT = 10;

/* ───────────── the aerial frame ───────────── */

/** A square frame of spanM metres on a side, centred on lat/lon, as the
 *  degree box the imagery service is asked for. Equirectangular, which at
 *  yard scale is off by far less than a pixel. */
export function frameBBox(lat, lon, spanM) {
  const dLat = (spanM / 2) / M_PER_DEG_LAT;
  const dLon = (spanM / 2) / (M_PER_DEG_LAT * Math.cos(lat * Math.PI / 180));
  return { minLon: lon - dLon, minLat: lat - dLat, maxLon: lon + dLon, maxLat: lat + dLat };
}

export const ftPerPixel = (spanM, px) => spanM * FT_PER_M / px;

/** Clicked points in image pixels -> feet. */
export function pixelsToFeet(ptsPx, spanM, px) {
  const k = ftPerPixel(spanM, px);
  return ptsPx.map(p => [p[0] * k, p[1] * k]);
}

/* ───────────── polygon maths ───────────── */

export function areaSqft(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return Math.abs(a) / 2;
}

function areaSigned(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; }
  return a;
}

export function perimeterFt(pts) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    s += Math.hypot(q[0] - p[0], q[1] - p[1]);
  }
  return s;
}

export function bounds(pts) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  return { minX, minY, maxX, maxY, w: maxX - minX, d: maxY - minY };
}

/** Two edges that cross make an area nobody can trust. */
export function selfIntersects(pts) {
  const n = pts.length;
  const ccw = (a, b, c) => (c[1] - a[1]) * (b[0] - a[0]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      const a = pts[i], b = pts[(i + 1) % n], c = pts[j], d = pts[(j + 1) % n];
      if (ccw(a, c, d) * ccw(b, c, d) < 0 && ccw(a, b, c) * ccw(a, b, d) < 0) return true;
    }
  }
  return false;
}

/** A rectangle, for people who would rather type than trace. */
export const rectPoly = (wFt, dFt) => [[0, 0], [wFt, 0], [wFt, dFt], [0, dFt]];

/* ───────────── slope ───────────── */

/** elevs: feet above sea level at each of the points (feet, same order). */
export function slopeInfo(elevsFt, ptsFt) {
  const e = elevsFt.filter(v => Number.isFinite(v));
  if (e.length < 2 || e.length !== elevsFt.length) return null;
  const relief = Math.max(...e) - Math.min(...e);
  let run = 0;
  for (let i = 0; i < ptsFt.length; i++) for (let j = i + 1; j < ptsFt.length; j++) {
    run = Math.max(run, Math.hypot(ptsFt[i][0] - ptsFt[j][0], ptsFt[i][1] - ptsFt[j][1]));
  }
  if (!(run > 0)) return null;
  const pct = relief / run * 100;
  const label = pct <= SLOPE_FLAT_MAX_PCT ? "flat" : pct <= SLOPE_MILD_MAX_PCT ? "mild" : "steep";
  return { label: label, reliefFt: relief, pct: pct };
}

/* ───────────── hand-off to the yard designer ───────────── */

/**
 * The yard designer draws rectangles and ovals, not free polygons, so a
 * traced outline goes in as the yard size (its bounding box) plus ONE area
 * of the SAME square footage, shaped like the box. The designer then prices
 * the area it is given. The shape is an approximation and the page says so.
 *
 * kind: "patio" (pavers) or "concrete". Returns inches, the designer's unit.
 */
export function yardPrefill(areaSqftIn, wFt, dFt, kind) {
  const area = Math.max(1, Number(areaSqftIn) || 0);
  const clamp = v => Math.max(YARD_MIN_FT, Math.min(YARD_MAX_FT, Number(v) || 0));
  const w = clamp(wFt), d = clamp(dFt);
  const k = Math.min(1, Math.sqrt(area / (w * d)));
  const iw = Math.max(24, Math.round(w * k * 12)), id = Math.max(24, Math.round(d * k * 12));
  const YW = Math.round(w * 12), YD = Math.round(d * 12);
  const item = {
    x: Math.round((YW - iw) / 2), y: Math.round((YD - id) / 2), w: iw, d: id, type: "patio",
    mat: kind === "concrete" ? "broom" : "standard", pattern: "running"
  };
  return { yardW: YW, yardD: YD, item: item };
}

/* ───────────── DXF (AutoCAD R12 ASCII, units = feet) ───────────── */

export function buildDxf(ptsFt, meta) {
  const m = meta || {};
  const out = [];
  const g = (code, val) => { out.push(String(code)); out.push(String(val)); };
  const n = v => (Math.round(v * 1000) / 1000).toString();
  const asc = s => String(s).replace(/[^\x20-\x7E]/g, "-");   // R12 text is plain ASCII
  const flip = pts => pts.map(p => [p[0], -p[1]]);
  const pts = flip(ptsFt);

  g(0, "SECTION"); g(2, "HEADER"); g(9, "$ACADVER"); g(1, "AC1009"); g(0, "ENDSEC");
  g(0, "SECTION"); g(2, "TABLES");
  g(0, "TABLE"); g(2, "LTYPE"); g(70, 1);
  g(0, "LTYPE"); g(2, "CONTINUOUS"); g(70, 0); g(3, "Solid line"); g(72, 65); g(73, 0); g(40, 0.0);
  g(0, "ENDTAB");
  g(0, "TABLE"); g(2, "LAYER"); g(70, 3);
  for (const l of ["YARD", "LENGTHS", "NOTES"]) { g(0, "LAYER"); g(2, l); g(70, 0); g(62, 7); g(6, "CONTINUOUS"); }
  g(0, "ENDTAB");
  g(0, "ENDSEC");

  g(0, "SECTION"); g(2, "ENTITIES");
  g(0, "POLYLINE"); g(8, "YARD"); g(66, 1); g(70, 1);
  for (const p of pts) { g(0, "VERTEX"); g(8, "YARD"); g(10, n(p[0])); g(20, n(p[1])); g(30, 0); }
  g(0, "SEQEND"); g(8, "YARD");

  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (len < 0.5) continue;
    g(0, "TEXT"); g(8, "LENGTHS");
    g(10, n((p[0] + q[0]) / 2)); g(20, n((p[1] + q[1]) / 2)); g(30, 0); g(40, 1.2);
    g(1, len.toFixed(1) + " ft");
  }

  const b = bounds(pts);
  const lines = [
    "Yard outline" + (m.projectType ? " - " + m.projectType : ""),
    "Area " + Math.round(areaSqft(ptsFt)).toLocaleString("en-US") + " sq ft, edge " + Math.round(perimeterFt(ptsFt)) + " ft",
    "Units: feet. Scale 1:1.",
    m.note || NOTE_AERIAL,
    m.date ? "Date " + m.date : ""
  ].filter(Boolean);
  lines.forEach((t, i) => {
    g(0, "TEXT"); g(8, "NOTES"); g(10, n(b.minX)); g(20, n(b.minY - 4 - i * 2.2)); g(30, 0); g(40, 1.5); g(1, asc(t));
  });
  g(0, "ENDSEC"); g(0, "EOF");
  return out.join("\r\n") + "\r\n";
}

/* ───────────── PDF (one page, vector, to scale) ───────────── */

/** Standard plan scales, feet of ground per inch of paper. */
export const SCALES_FT_PER_IN = [1, 2, 4, 5, 8, 10, 15, 20, 25, 30, 40, 50, 60, 80, 100, 150, 200];

export function pickScale(wFt, dFt, boxInW, boxInH) {
  for (const s of SCALES_FT_PER_IN) if (wFt / s <= boxInW && dFt / s <= boxInH) return s;
  return SCALES_FT_PER_IN[SCALES_FT_PER_IN.length - 1];
}

const PAGE_W = 792, PAGE_H = 612;       // US Letter, landscape, in points

/* Helvetica via WinAnsi: an em dash is byte 0x97 (octal 227). */
function pdfStr(s) {
  let o = "";
  for (const ch of String(s)) {
    if (ch === "—") o += "\\227";
    else if (ch === "(" || ch === ")" || ch === "\\") o += "\\" + ch;
    else if (ch.charCodeAt(0) < 32 || ch.charCodeAt(0) > 126) o += "?";
    else o += ch;
  }
  return "(" + o + ")";
}

export function buildPdf(ptsFt, meta) {
  const m = meta || {};
  const marginX = 54, top = 96, bottom = 78;
  const boxW = PAGE_W - marginX * 2, boxH = PAGE_H - top - bottom;
  const b = bounds(ptsFt);
  const scale = pickScale(b.w, b.d, boxW / 72, boxH / 72);       // ft per inch
  const k = 72 / scale;                                           // points per foot
  const ox = marginX + (boxW - b.w * k) / 2 - b.minX * k;
  const oy = PAGE_H - bottom - (boxH - b.d * k) / 2 + b.minY * k; // y up in PDF
  const X = x => (ox + x * k).toFixed(2), Y = y => (oy - y * k).toFixed(2);

  const c = [];
  const text = (x, y, size, s, bold) => c.push("BT /" + (bold ? "F2" : "F1") + " " + size + " Tf " + x.toFixed(2) + " " + y.toFixed(2) + " Td " + pdfStr(s) + " Tj ET");

  text(marginX, PAGE_H - 54, 20, "Yard outline" + (m.projectType ? " - " + m.projectType : ""), true);
  text(marginX, PAGE_H - 74, 11,
    "Area " + Math.round(areaSqft(ptsFt)).toLocaleString("en-US") + " sq ft   Edge " + Math.round(perimeterFt(ptsFt)) + " ft" +
    (m.slope ? "   Ground: " + m.slope : "") + (m.date ? "   " + m.date : ""));

  c.push("0.9 g"); c.push(Number(X(0)) + " " + Number(Y(0)) + " 0 0 re"); c.push("n");     // (no fill; keeps the stream tidy)
  c.push("0.93 0.95 0.98 rg 0.12 0.2 0.35 RG 1.4 w");
  ptsFt.forEach((p, i) => c.push(X(p[0]) + " " + Y(p[1]) + (i ? " l" : " m")));
  c.push("h B");

  c.push("0.1 g");
  const cw = areaSigned(ptsFt) >= 0 ? 1 : -1;
  for (let i = 0; i < ptsFt.length; i++) {
    const p = ptsFt[i], q = ptsFt[(i + 1) % ptsFt.length];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (len * k < 26) continue;
    /* Outward of the edge, so the line never strikes through the number. */
    const nx = (q[1] - p[1]) / len * cw, ny = -(q[0] - p[0]) / len * cw;
    text((ox + (p[0] + q[0]) / 2 * k) - 12 + nx * 20, (oy - (p[1] + q[1]) / 2 * k) - 3 - ny * 12, 8, len.toFixed(1) + " ft");
  }

  /* Scale bar: exactly one inch of paper. */
  const sy = bottom - 14;
  c.push("0 g 1 w " + marginX + " " + sy + " m " + (marginX + 72) + " " + sy + " l S");
  c.push(marginX + " " + (sy - 3) + " m " + marginX + " " + (sy + 3) + " l S " + (marginX + 72) + " " + (sy - 3) + " m " + (marginX + 72) + " " + (sy + 3) + " l S");
  text(marginX + 80, sy - 3, 9, "= " + scale + " ft     Scale 1 in = " + scale + " ft. Print at 100% (no fit to page).");
  text(marginX, sy - 22, 10, m.note || NOTE_AERIAL, true);
  text(marginX, sy - 36, 8, "Concept plan for budgeting. Not a survey. Sizes and pricing come from the designer and the site walk.");

  const stream = c.join("\n");
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + PAGE_W + " " + PAGE_H + "] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>",
    "<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"
  ];
  let pdf = "%PDF-1.4\n";
  const offs = [];
  objs.forEach((o, i) => { offs.push(pdf.length); pdf += (i + 1) + " 0 obj\n" + o + "\nendobj\n"; });
  const xref = pdf.length;
  pdf += "xref\n0 " + (objs.length + 1) + "\n0000000000 65535 f \n" +
    offs.map(o => String(o).padStart(10, "0") + " 00000 n \n").join("") +
    "trailer\n<< /Size " + (objs.length + 1) + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n";
  const bytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i++) bytes[i] = pdf.charCodeAt(i) & 255;
  return { bytes: bytes, scaleFtPerIn: scale };
}

/* ───────────── feet back to the map ───────────── */

/** A point in the aerial frame (feet from its top-left, y down) as lat/lon,
 *  so its ground height can be asked for. */
export function feetToLatLon(pt, center, spanM) {
  const spanFt = spanM * FT_PER_M;
  const dxM = (pt[0] - spanFt / 2) / FT_PER_M;
  const dyM = (pt[1] - spanFt / 2) / FT_PER_M;
  return {
    lat: center.lat - dyM / M_PER_DEG_LAT,
    lon: center.lon + dxM / (M_PER_DEG_LAT * Math.cos(center.lat * Math.PI / 180))
  };
}

/** The designer's yard box is capped at 600 ft a side and floored at 10 ft. */
export const YARD_MAX_FT = 600, YARD_MIN_FT = 10;

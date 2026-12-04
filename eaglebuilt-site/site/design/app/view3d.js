/**
 * WebGL view of an island that is already laid out. Geometry comes from
 * scene-plan.js. This module does not import the parser and does not pack.
 * Three.js loads only after createView() runs, which the page calls when
 * the 3D view opens with ?gl=1.
 */
import { islandBoxes } from "./scene-plan.js";

const TILE = 28;

/* Direction from the island toward the sun, shared by the sky shader and the
   DirectionalLight so the painted sun and the cast shadows agree. */
const SUN_DIR = [-0.344, 0.840, 0.420];

/* A lightweight procedural outdoor sky: a large back-faced dome with a
   zenith/horizon/ground gradient and a soft sun disk. Rendered as the scene
   background AND fed to PMREMGenerator so reflections read as "outdoors"
   without shipping any HDRI or binary asset. */
function makeSky(THREE) {
  const uniforms = {
    /* The camera pitches DOWN onto the island and frames it tight, so the top
       of a rendered frame sits only about four degrees above the horizon. At
       the old exponent of 0.7 that put the visible band at pow(0.074, 0.7) =
       0.17 - barely a fifth of the way from the near-white horizon to the
       blue - so the backdrop read as a grey wash and the sky was, in effect,
       off screen. Measured, not guessed.

       Rather than move the camera and undo the island framing, the gradient
       comes down to meet it: a horizon that is already pale BLUE instead of
       near white, a deeper zenith to give the ramp somewhere to go, and a
       much lower exponent so the blue arrives within a few degrees of the
       horizon. Same dome also feeds PMREMGenerator, so reflections pick up
       the sky too. */
    topColor: { value: new THREE.Color(0x3e86d8) },
    horizonColor: { value: new THREE.Color(0xdceaf7) },
    groundColor: { value: new THREE.Color(0x9a9a9a) },
    exponent: { value: 0.28 },
    sunDir: { value: new THREE.Vector3(SUN_DIR[0], SUN_DIR[1], SUN_DIR[2]).normalize() },
    sunColor: { value: new THREE.Color(0xfff4e2) }
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: [
      "varying vec3 vDir;",
      "void main() {",
      "  vec3 center = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;",
      "  vDir = (modelMatrix * vec4(position, 1.0)).xyz - center;",
      "  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);",
      "}"
    ].join("\n"),
    fragmentShader: [
      "uniform vec3 topColor;",
      "uniform vec3 horizonColor;",
      "uniform vec3 groundColor;",
      "uniform float exponent;",
      "uniform vec3 sunDir;",
      "uniform vec3 sunColor;",
      "varying vec3 vDir;",
      "void main() {",
      "  vec3 dir = normalize(vDir);",
      "  vec3 col;",
      "  if (dir.y >= 0.0) col = mix(horizonColor, topColor, pow(clamp(dir.y, 0.0, 1.0), exponent));",
      "  else col = mix(horizonColor, groundColor, clamp(-dir.y * 3.0, 0.0, 1.0));",
      "  float s = max(dot(dir, normalize(sunDir)), 0.0);",
      "  col += sunColor * pow(s, 440.0) * 0.9;",
      "  col += sunColor * pow(s, 9.0) * 0.12;",
      "  gl_FragColor = vec4(col, 1.0);",
      "}"
    ].join("\n")
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), mat);
  mesh.scale.setScalar(3200);
  mesh.renderOrder = -1;
  return mesh;
}

function noise(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

/* Stone wants more pixels than a flat finish. At the 28in tile a 128px map
   leaves a ledgestone course about 12 pixels tall, which cannot show a joint
   and a lit edge at the same time - which is why the old ledgestone read as a
   flat grid. */
const RES = { stack: 256, cult: 256, flag: 256 };

function paint(draw, n) {
  const c = document.createElement("canvas");
  c.width = n;
  c.height = n;
  const g = c.getContext("2d");
  const height = new Float32Array(n * n);
  draw(g, height, n);
  return { color: c, height, n };
}

/* Move a hex colour toward white (amt > 0) or black (amt < 0). */
function shade(hex, amt) {
  const v = parseInt(hex.slice(1), 16);
  const ch = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map(c => {
    const t = amt > 0 ? 255 : 0;
    return Math.round(c + (t - c) * Math.abs(amt));
  });
  return "rgb(" + ch[0] + "," + ch[1] + "," + ch[2] + ")";
}

/* One stone, drawn from a spec so the wrapped copy at x-n is identical.
   A vertical gradient plus a lit top edge and a shadowed bottom edge is what
   separates stone from a filled rectangle; the height field carries the same
   relief so the normal map shows the joint and the bevel. */
function paintStone(g, height, n, x0, y0, x1, y1, s) {
  const w = x1 - x0, h = y1 - y0;
  if (w <= 0 || h <= 0) return;
  const grad = g.createLinearGradient(0, y0, 0, y1);
  grad.addColorStop(0, shade(s.col, 0.06));
  grad.addColorStop(0.45, s.col);
  grad.addColorStop(1, shade(s.col, -0.10));
  g.fillStyle = grad;
  g.fillRect(x0, y0, w, h);

  /* Grain within the stone, so a big slab is not one flat wash. Soft and
     elongated: short high-contrast dots read as dirt on a large flagstone,
     which is exactly how the first attempt looked. */
  for (let k = 0; k < s.specks; k++) {
    const px = x0 + noise(s.id, k * 2 + 1) * w;
    const py = y0 + noise(k * 2 + 3, s.id) * h;
    g.fillStyle = shade(s.col, (noise(s.id + k, 7) - 0.5) * s.speckAmt);
    g.fillRect(px, py, 1 + noise(k, s.id) * s.speckLen, 1);
  }

  g.fillStyle = shade(s.col, 0.11);
  g.fillRect(x0, y0, w, 1);
  g.fillStyle = shade(s.col, -0.19);
  g.fillRect(x0, y1 - 1, w, 1);
  /* the ends: a shadow down the right of each stone and a catch of light
     down the left is what separates one piece from its neighbour */
  g.fillStyle = shade(s.col, -0.27);
  g.fillRect(x1 - 1, y0, 1, h);
  g.fillStyle = shade(s.col, 0.13);
  g.fillRect(x0, y0, 1, h);

  const X0 = Math.max(0, Math.round(x0)), X1 = Math.min(n, Math.round(x1));
  const Y0 = Math.max(0, Math.round(y0)), Y1 = Math.min(n, Math.round(y1));
  for (let y = Y0; y < Y1; y++) {
    const vb = (y >= Y1 - 2) ? 0.55 : (y <= Y0 ? 0.8 : 1);
    for (let x = X0; x < X1; x++) {
      const hb = (x >= X1 - 2) ? 0.6 : (x <= X0 ? 0.82 : 1);
      height[y * n + x] = s.h * Math.min(vb, hb);
    }
  }
}

/* A coursed stone wall that reads as veneer rather than as a tiled grid:
   stones vary in length along the course, courses vary in height, and each
   stone takes its own colour off the palette. Course heights and stone
   lengths are normalised to fill the tile exactly and every stone is drawn
   again at x-n, so it still tiles seamlessly under RepeatWrapping. */
function stoneWall(g, height, n, o) {
  if (o.splitP == null) o.splitP = 0;
  if (o.minPiece == null) o.minPiece = n * 2 / 28;
  let seed = o.seed;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.fillStyle = o.mortar;
  g.fillRect(0, 0, n, n);
  const j = o.joint;
  let id = 0;

  const rows = Math.max(2, Math.round(n / o.courseH));
  const hs = [];
  let tot = 0;
  for (let r = 0; r < rows; r++) { const v = 1 + (rnd() - 0.5) * 2 * o.courseJit; hs.push(v); tot += v; }
  for (let r = 0; r < rows; r++) hs[r] = hs[r] * n / tot;

  let y = 0;
  for (let r = 0; r < rows; r++) {
    const y0 = y, y1 = y + hs[r];
    y = y1;
    const ws = [];
    let wt = 0;
    while (wt < n) { const w = o.wMin + rnd() * (o.wMax - o.wMin); ws.push(w); wt += w; }
    for (let i = 0; i < ws.length; i++) ws[i] = ws[i] * n / wt;

    let x = -rnd() * ws[0];
    for (let i = 0; i < ws.length; i++) {
      const a = x + j / 2, b = x + ws[i] - j / 2;
      const top = y0 + j / 2, bot = y1 - j / 2;

      /* Split the cell into stacked pieces now and then, so small stones sit
         among the long ones and the coursing stops reading as courses. Only
         worth it where the pieces stay big enough to show a face. */
      const room = (bot - top) > o.minPiece * 2 + j;
      const parts = (room && rnd() < o.splitP) ? (rnd() < 0.3 ? 3 : 2) : 1;
      const cuts = [];
      if (parts === 1) cuts.push([top, bot]);
      else {
        const fr = [];
        let ft = 0;
        for (let p = 0; p < parts; p++) { const v = 0.6 + rnd() * 0.8; fr.push(v); ft += v; }
        let yy = top;
        for (let p = 0; p < parts; p++) {
          const next = p === parts - 1 ? bot : yy + (bot - top) * fr[p] / ft;
          cuts.push([yy + (p ? j / 2 : 0), next - (p < parts - 1 ? j / 2 : 0)]);
          yy = next;
        }
      }

      for (const [cy0, cy1] of cuts) {
        const s = {
          id: ++id,
          col: shade(o.palette[Math.floor(rnd() * o.palette.length)], (rnd() - 0.5) * 2 * o.jit),
          h: 0.55 + rnd() * 0.45,
          specks: o.specks,
          speckAmt: o.speckAmt == null ? 0.3 : o.speckAmt,
          speckLen: o.speckLen == null ? 2 : o.speckLen
        };
        paintStone(g, height, n, a, cy0, b, cy1, s);
        paintStone(g, height, n, a - n, cy0, b - n, cy1, s);
      }
      x += ws[i];
    }
  }
}

function brick(g, height, n, color, mortar, h, w) {
  g.fillStyle = mortar;
  g.fillRect(0, 0, n, n);
  const rows = Math.max(2, Math.round(n / h));
  const cols = Math.max(2, Math.round(n / w));
  for (let row = 0; row < rows; row++) {
    const y0 = Math.floor(row * n / rows) + 1;
    const y1 = Math.floor((row + 1) * n / rows) - 1;
    const shift = row % 2 ? w / 2 : 0;
    for (let col = -1; col <= cols; col++) {
      const x0 = Math.floor(col * n / cols + shift) + 1;
      const x1 = Math.floor((col + 1) * n / cols + shift) - 1;
      g.fillStyle = color(row, col);
      g.fillRect(x0, y0, x1 - x0, y1 - y0);
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        if (x >= 0 && x < n && y >= 0 && y < n) height[y * n + x] = 0.65;
      }
    }
  }
}

function speckle(g, height, n, base, dot, count) {
  g.fillStyle = base;
  g.fillRect(0, 0, n, n);
  for (let i = 0; i < count; i++) {
    const x = Math.floor(noise(i, 3) * n);
    const y = Math.floor(noise(3, i) * n);
    g.fillStyle = dot(i);
    g.fillRect(x, y, 1, 1);
    if (y < n && x < n) height[y * n + x] = 0.05;
  }
}

const PAINTERS = {
  stucco(g, height, n) {
    g.fillStyle = "#9c9588";
    g.fillRect(0, 0, n, n);
    for (let i = 0; i < 1800; i++) {
      const x = Math.floor(noise(i, 1) * n);
      const y = Math.floor(noise(2, i) * n);
      const shade = 130 + Math.floor(noise(i, 4) * 55);
      g.fillStyle = "rgb(" + shade + "," + (shade - 4) + "," + (shade - 12) + ")";
      g.fillRect(x, y, 2, 2);
      height[y * n + x] = noise(i, 8) * 0.55;
    }
  },
  /* Ledgestone, off the grey-and-tan stacked job: thin dry-stacked courses,
     no real mortar - the line between courses is a shadow, so the joint is
     hairline and dark and the stone does the work. Warm greys with gold and
     buff running through them, not the flat brown-grey this used to be. */
  stack(g, height, n) {
    stoneWall(g, height, n, {
      seed: 7, mortar: "#6a6358", joint: n / 110, courseH: n * 2.4 / 28, courseJit: 0.34,
      wMin: n * 5 / 28, wMax: n * 15 / 28, jit: 0.12,
      specks: 8, speckAmt: 0.24, speckLen: 5,
      palette: ["#A9A08C", "#8C8578", "#B9AE93", "#7E7668", "#9A9183", "#C0B49A",
               "#6E6A61", "#A8977A"]
    });
  },
  /* Fieldstone, off the cream limestone jobs: buff and cream with gold in it,
     a tight joint the colour of the stone beside it, and a wide spread of
     stone sizes in every course - small near-square pieces packed between
     long ones, which is what stops it reading as courses at all. */
  cult(g, height, n) {
    stoneWall(g, height, n, {
      seed: 23, mortar: "#9A8D76", joint: n / 90, courseH: n * 5.5 / 28, courseJit: 0.46,
      splitP: 0.5, minPiece: n * 1.9 / 28,
      wMin: n * 3.5 / 28, wMax: n * 15 / 28, jit: 0.13,
      specks: 18, speckAmt: 0.17, speckLen: 5,
      palette: ["#E4D7BC", "#D3C3A4", "#EFE6D0", "#C4B393", "#DCCDB0", "#B8AC95",
               "#E9DCC2", "#CBBA9C"]
    });
  },
  /* Flagstone: the same warm family but big irregular slabs, laid with a
     visible joint. Courses vary enough in height that the coursing breaks. */
  flag(g, height, n) {
    stoneWall(g, height, n, {
      seed: 51, mortar: "#8B8069", joint: n / 56, courseH: n * 9 / 28, courseJit: 0.44,
      splitP: 0.22, minPiece: n * 3 / 28,
      wMin: n * 10 / 28, wMax: n * 26 / 28, jit: 0.12,
      specks: 30, speckAmt: 0.14, speckLen: 11,
      palette: ["#CFC5B0", "#B9AE98", "#DED5C0", "#A2937B", "#C2B69F", "#AFA794"]
    });
  },
  brickw(g, height, n) { brick(g, height, n, (r, c) => ["#f1ede5", "#e9e4db", "#e7e2d8", "#c7c7c0"][(r + c) & 3], "#ddd6cc", 12, 28); },
  brick(g, height, n) { brick(g, height, n, (r, c) => ["#8c4a38", "#7a3e2e", "#a05b44", "#6e3a2c"][(r + c) & 3], "#c4b2a4", 12, 28); },
  tile(g, height, n) { brick(g, height, n, (r, c) => ["#3b4350", "#2a2f38", "#6b7480"][(r + c) & 2], "#1c2128", 32, 56); },
  concrete(g, height, n) { speckle(g, height, n, "#8a8884", (i) => (i % 4 ? "#a09e99" : "#65635f"), 900); },
  concretew(g, height, n) { speckle(g, height, n, "#c9c4ba", (i) => (i % 3 ? "#ddd8ce" : "#9e978c"), 800); },
  /* Light and dark grey, either side of the standard mid grey, so the three
     read as one concrete family rather than three unrelated colours. */
  concretelg(g, height, n) { speckle(g, height, n, "#bab8b3", (i) => (i % 4 ? "#cfcdc8" : "#9a9893"), 850); },
  concretedg(g, height, n) { speckle(g, height, n, "#52504d", (i) => (i % 4 ? "#666460" : "#3d3b39"), 850); },
  concrete2(g, height, n) { speckle(g, height, n, "#8a8884", (i) => (i % 4 ? "#a4a29d" : "#6a6864"), 700); },
  granite(g, height, n) { speckle(g, height, n, "#5a5f66", (i) => ["#3e434a", "#8b919a", "#2c3036", "#6a7078"][i & 3], 2400); },
  quartz(g, height, n) { speckle(g, height, n, "#e4e1d8", (i) => (i % 5 ? "#f4f2ec" : "#b9b4aa"), 1800); },
  quartzite(g, height, n) { speckle(g, height, n, "#c5cad0", (i) => ["#9aa3ac", "#eef1f4", "#7e8790"][i % 3], 2000); },
  tilep(g, height, n) { brick(g, height, n, (r, c) => ["#9a8f80", "#b5ab9c", "#7e7568"][(r + c) & 2], "#6a6156", 40, 40); }
};

/* Photographs of EagleBuilt's own finished walls, cropped to nothing but
   stone, lighting flattened and made to wrap. INCHES is how much wall one
   tile covers, estimated from course heights in the source photo - it is the
   dial to turn if the stone reads too big or too small on the island.

   Only the two finishes we have a square-on, evenly-lit photo of are here.
   Flagstone and the brick and tile finishes stay procedural rather than be
   faked from a photo of something else. */
const PHOTO = {
  cult:  { src: "/design/app/tex/stone-fieldstone.jpg", inches: 40 },
  stack: { src: "/design/app/tex/stone-ledgestone.jpg", inches: 22 }
};

/* A photo gives colour only. Derive the relief from its own luminance: dark
   is recessed joint, light is a stone face catching the sun. Crude next to a
   scanned normal map, but it tracks the real stone instead of a pattern. */
function withPhoto(THREE, base, spec) {
  const { map: color, normalMap: normal, roughnessMap: roughness } = base;
  /* One tile covers spec.inches of wall; the UVs are already scaled to TILE
     inches, so the repeat makes up the difference. */
  const rep = TILE / spec.inches;
  color.repeat.set(rep, rep);
  normal.repeat.set(rep, rep);
  roughness.repeat.set(rep, rep);

  const img = new Image();
  img.onload = () => {
    color.dispose();
    color.image = img;
    color.colorSpace = THREE.SRGBColorSpace;
    color.needsUpdate = true;
    const N = img.width;
    const c = document.createElement("canvas");
    c.width = N; c.height = N;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, N, N).data;
    const h = new Float32Array(N * N);
    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      h[p] = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
    }
    const at = (x, y) => h[((y + N) % N) * N + ((x + N) % N)];
    const nc = document.createElement("canvas");
    nc.width = N; nc.height = N;
    const ng = nc.getContext("2d");
    const nimg = ng.createImageData(N, N);
    const rc = document.createElement("canvas");
    rc.width = N; rc.height = N;
    const rg = rc.getContext("2d");
    const rimg = rg.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const dx = at(x + 2, y) - at(x - 2, y);
      const dy = at(x, y + 2) - at(x, y - 2);
      const i = (y * N + x) * 4;
      nimg.data[i] = 128 + dx * 150;
      nimg.data[i + 1] = 128 - dy * 150;
      nimg.data[i + 2] = 215;
      nimg.data[i + 3] = 255;
      /* joints sit in shadow, so the darker it is the rougher we call it */
      const r = 150 + Math.round((1 - h[y * N + x]) * 80);
      rimg.data[i] = rimg.data[i + 1] = rimg.data[i + 2] = r;
      rimg.data[i + 3] = 255;
    }
    ng.putImageData(nimg, 0, 0);
    rg.putImageData(rimg, 0, 0);
    normal.dispose(); normal.image = nc; normal.needsUpdate = true;
    roughness.dispose(); roughness.image = rc; roughness.needsUpdate = true;
  };
  img.onerror = () => {
    /* keep the procedural maps already in place */
    console.warn("stone photo did not load, staying procedural: " + spec.src);
  };
  img.src = spec.src;
  return base;
}

function mapsFor(THREE, key) {
  const base = mapsProcedural(THREE, key);
  return PHOTO[key] ? withPhoto(THREE, base, PHOTO[key]) : base;
}

function mapsProcedural(THREE, key) {
  const painter = PAINTERS[key] || PAINTERS.stucco;
  const painted = paint(painter, RES[key] || 128);
  const N = painted.n;
  const color = new THREE.CanvasTexture(painted.color);
  color.wrapS = color.wrapT = THREE.RepeatWrapping;
  color.colorSpace = THREE.SRGBColorSpace;
  const n = document.createElement("canvas");
  n.width = N;
  n.height = N;
  const g = n.getContext("2d");
  const img = g.createImageData(N, N);
  const h = painted.height;
  const at = (x, y) => h[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = at(x + 1, y) - at(x - 1, y);
    const dy = at(x, y + 1) - at(x, y - 1);
    const i = (y * N + x) * 4;
    img.data[i] = 128 + dx * 90;
    img.data[i + 1] = 128 - dy * 90;
    img.data[i + 2] = 220;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const normal = new THREE.CanvasTexture(n);
  normal.wrapS = normal.wrapT = THREE.RepeatWrapping;
  const rough = document.createElement("canvas");
  rough.width = N;
  rough.height = N;
  const rg = rough.getContext("2d");
  rg.fillStyle = key === "quartz" || key === "granite" || key === "quartzite" ? "#6a6a6a" : "#b4b4b4";
  rg.fillRect(0, 0, N, N);
  /* On stone the mortar should read rougher than the stone faces, otherwise
     the whole wall takes the same sheen and the joints disappear under a
     low sun. The height field already separates the two. */
  if (RES[key]) {
    const ri = rg.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const v = h[y * N + x];
      const r = v > 0.1 ? 150 + Math.round(v * 40) : 232;
      const i = (y * N + x) * 4;
      ri.data[i] = ri.data[i + 1] = ri.data[i + 2] = r;
      ri.data[i + 3] = 255;
    }
    rg.putImageData(ri, 0, 0);
  }
  const roughness = new THREE.CanvasTexture(rough);
  roughness.wrapS = roughness.wrapT = THREE.RepeatWrapping;
  return { map: color, normalMap: normal, roughnessMap: roughness };
}

function patioMesh(THREE) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const g = c.getContext("2d");
  /* A neutral grey wash reading as matte concrete, darkening softly toward the
     centre so the island sits in a shallow pool of ambient occlusion. No tan
     tint and no painted paver joints: the floor is plain concrete grey, and the
     cast contact shadow comes from the ShadowMaterial plane below. */
  const wash = g.createRadialGradient(128, 128, 20, 128, 128, 128);
  wash.addColorStop(0, "rgba(60,60,62,0.30)");
  wash.addColorStop(0.55, "rgba(72,72,74,0.14)");
  wash.addColorStop(1, "rgba(154,154,154,0)");
  g.fillStyle = wash;
  g.fillRect(0, 0, 256, 256);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(1, 48),
    new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.95, metalness: 0, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.04;
  return mesh;
}

function paverMesh(THREE) {
  const N = 512, cells = 2, size = N / cells;
  const c = document.createElement("canvas");
  c.width = c.height = N;
  const g = c.getContext("2d");
  g.fillStyle = "#6f6a61";
  g.fillRect(0, 0, N, N);
  for (let y = 0; y < cells; y++) for (let x = 0; x < cells; x++) {
    const v = Math.floor(noise(x + 3, y + 9) * 10);
    g.fillStyle = "rgb(" + (148 + v) + "," + (141 + v) + "," + (130 + v) + ")";
    g.fillRect(x * size + 3, y * size + 3, size - 6, size - 6);
  }
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = noise(i, 5) > 0.5 ? "rgba(255,255,255,0.12)" : "rgba(60,50,40,0.12)";
    g.fillRect(noise(i, 1) * N, noise(2, i) * N, 2, 2);
  }
  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  const side = 6000;
  map.repeat.set(side / 48, side / 48);   // two 24in pavers per tile
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(side, side),
    new THREE.MeshStandardMaterial({ map, roughness: 0.93, metalness: 0 }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -0.08;
  mesh.receiveShadow = true;
  return mesh;
}

function brushMap(THREE) {
  const c = document.createElement("canvas");
  c.width = 32;
  c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = "#dedcd8";
  g.fillRect(0, 0, 32, 128);
  for (let x = 0; x < 32; x++) {
    const n = noise(x, 6);
    const shade = Math.floor(198 + n * 42);
    g.fillStyle = "rgb(" + shade + "," + shade + "," + (shade - 2) + ")";
    g.fillRect(x, 0, 1, 128);
  }
  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4, 1);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function solid(THREE, color, metal, rough, extra) {
  return new THREE.MeshStandardMaterial(Object.assign({
    color, metalness: metal, roughness: rough, envMapIntensity: metal > 0.5 ? 1.2 : 0.5
  }, extra || {}));
}

function FINISH_OR_COUNTER(mat) {
  return mat === "stucco" || mat === "stack" || mat === "cult" || mat === "flag" || mat === "brickw" || mat === "brick" || mat === "tile"
    || mat === "concrete" || mat === "concretew" || mat === "concrete2" || mat === "granite" || mat === "quartz" || mat === "quartzite" || mat === "tilep"
    || mat.endsWith("Edge");
}

function cylMesh(THREE, part, mat) {
  const h = Math.max(0.1, part.y1 - part.y0);
  const geo = new THREE.CylinderGeometry(part.r, part.r, h, 28);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(part.x, (part.y0 + part.y1) / 2, part.z);
  return mesh;
}

function tubeMesh(THREE, part, mat) {
  const a = part.a;
  const b = part.b;
  const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = Math.max(0.05, dir.length());
  const geo = new THREE.CylinderGeometry(part.r, part.r, len, 12);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

function barrelMesh(THREE, part, mat) {
  const segs = 16;
  const e = part.pw || 2;
  const prof = [];
  for (let i = 0; i <= segs; i++) {
    const th = Math.PI * i / segs;
    const ct = Math.cos(th);
    const st = Math.sin(th);
    let px = (ct < 0 ? -1 : 1) * Math.pow(Math.abs(ct), 2 / e) * part.d / 2;
    const py = Math.pow(Math.abs(st), 2 / e) * part.h;
    if (part.flat && px < 0) px *= 0.78;
    prof.push([px, py]);
  }
  const pos = [];
  const idx = [];
  for (const end of [-part.w / 2, part.w / 2]) {
    for (const p of prof) {
      if (part.alongX) pos.push(end, p[1], p[0]);
      else pos.push(p[0], p[1], end);
    }
  }
  const n = prof.length;
  for (let i = 0; i < segs; i++) {
    idx.push(i, n + i, i + 1, i + 1, n + i, n + i + 1);
  }
  for (const start of [0, n]) {
    for (let i = 1; i < segs; i++) idx.push(start, start + i, start + i + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(part.x, part.y0, part.z);
  return mesh;
}

export async function createView(canvas, opts) {
  const THREE = await import("three");
  const { OrbitControls } = await import("three/addons/controls/OrbitControls.js");
  const { RoomEnvironment } = await import("three/addons/environments/RoomEnvironment.js");
  const phone = !!(opts && opts.phone);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.88;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  /* Shadow-freeze: the sun and island are static during camera orbit, so the
     per-frame shadow pass would re-render an identical map every frame. Turn
     off auto-update and flag needsUpdate only on the frames where casters or
     the light actually move (initial setup, layout rebuild in sync(), and the
     sun/shadow-camera move in placeCamera()). The map re-renders once on those
     frames, then stays frozen through pure orbit. */
  renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9fb8d6);
  const sky = makeSky(THREE);
  /* The painted sky is only the backdrop. Lighting and reflections come from a
     neutral room, so stainless reads as steel and tops keep their own colour
     instead of turning blue. */
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, 0.03).texture;
  scene.environmentIntensity = 0.65;
  pmrem.dispose();
  scene.add(sky);
  scene.fog = new THREE.Fog(0xdceaf7, 600, 2400);
  const camera = new THREE.PerspectiveCamera(48, 1, 1, 4000);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.48;
  controls.minDistance = 45;
  controls.maxDistance = 1800;
  const sun = new THREE.DirectionalLight(0xffecd2, 2.2);
  sun.position.set(-80, 160, 90);
  sun.castShadow = true;
  const shadow = phone ? 1024 : 2048;
  sun.shadow.mapSize.set(shadow, shadow);
  sun.shadow.bias = -0.00022;
  sun.shadow.normalBias = 0.5;
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 500;
  scene.add(sun);
  /* Outdoor fill: cool sky from above, warm bounce from the patio below, so
     shadowed faces keep detail and nothing is crushed to black. */
  scene.add(new THREE.HemisphereLight(0xeef2f8, 0x8f8272, 0.55));
  const pavers = paverMesh(THREE);
  pavers.material.map.anisotropy = renderer.capabilities.getMaxAnisotropy();
  scene.add(pavers);
  const patio = patioMesh(THREE);
  patio.receiveShadow = true;
  scene.add(patio);
  /* A large invisible plane under the island that only renders the shadow the
     sun casts, grounding the island with a soft contact shadow. ShadowMaterial
     keeps the patio decal and grid visible through it. */
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShadowMaterial({ opacity: 0.2 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0;
  ground.receiveShadow = true;
  scene.add(ground);
  let grid = null;
  /* The debug floor grid is intentionally OFF in the 3D view: the ground reads
     as plain concrete and the island edges separate on their own value. (The 2D
     plan keeps its own grid - that is a different renderer in index.html.) Any
     grid left from an earlier build is torn down and none is added back. */
  function showGrid() {
    if (grid) {
      scene.remove(grid);
      grid.geometry.dispose();
      grid.material.dispose();
      grid = null;
    }
  }
  const root = new THREE.Group();
  scene.add(root);
  const library = {};
  function material(mat) {
    if (library[mat]) return library[mat];
    const metal = {
      steel: ["#dcdbd7", 0.95, 0.3],
      steelDark: ["#a3a29e", 0.9, 0.36],
      standoff: ["#97958f", 0.8, 0.4],
      door: ["#cccbc7", 0.9, 0.38],
      handle: ["#e4e3df", 0.95, 0.22],
      grate: ["#45454a", 0.65, 0.5],
      hood: ["#2e2e30", 0.6, 0.4],
      cavity: ["#0e1116", 0.15, 0.72],
      dark: ["#232a33", 0.35, 0.55],
      flue: ["#3a4048", 0.6, 0.4],
      basin: ["#c4c3bf", 0.85, 0.32],
      knobRed: ["#c34a3e", 0.35, 0.42],
      glass: ["#26292d", 0.4, 0.06]
    };
    if (mat === "brushed") {
      return library.brushed = new THREE.MeshPhysicalMaterial({
        color: "#dcdbd7",
        map: brushMap(THREE),
        metalness: 0.9,
        roughness: 0.32,
        anisotropy: 0.35,
        anisotropyRotation: Math.PI / 2,
        envMapIntensity: 1.2
      });
    }
    if (metal[mat]) {
      const spec = metal[mat];
      const extra = mat === "glass" ? { transparent: true, opacity: 0.72 } : {};
      return library[mat] = solid(THREE, spec[0], spec[1], spec[2], extra);
    }
    if (mat === "toe") return library.toe = solid(THREE, "#10161f", 0.04, 0.9);
    const finish = mat.endsWith("Edge") ? mat.slice(0, -4) : mat;
    const maps = mapsFor(THREE, finish);
    const polished = finish === "granite" || finish === "quartz" || finish === "quartzite";
    const Mat = polished ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
    for (const t of [maps.map, maps.normalMap, maps.roughnessMap]) t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return library[mat] = new Mat({
      map: maps.map,
      normalMap: maps.normalMap,
      roughnessMap: maps.roughnessMap,
      color: mat.endsWith("Edge") ? "#d4d2ce" : "#f2f2f2",
      metalness: polished ? 0.04 : 0.02,
      roughness: mat.endsWith("Edge") ? 0.45 : (polished ? 0.22 : 0.84),
      ...(polished ? { clearcoat: 0.4, clearcoatRoughness: 0.3 } : {}),
      /* A photograph already carries its own light and colour. Letting the
         blue sky dome light it as hard as a flat procedural surface washed
         the warmth straight out: the limestone tile averages R-B +25, but
         rendered it came back at -4 to -18, i.e. colder than neutral. Less
         environment on the photo finishes keeps the stone the colour it is
         in the photograph. */
      envMapIntensity: polished ? 0.85 : (PHOTO[finish] ? 0.18 : 0.4)
    });
  }
  function tileUVs(geo, w, h) {
    const uv = geo.attributes.uv;
    if (!uv) return;
    const su = Math.max(0.35, w / TILE);
    const sv = Math.max(0.35, h / TILE);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
    uv.needsUpdate = true;
  }
  let frame = 0;
  let paused = false;
  let fitted = "";
  function resize() {
    const stage = canvas.parentElement;
    const w = (stage && stage.clientWidth) || canvas.clientWidth || 800;
    const h = (stage && stage.clientHeight) || canvas.clientHeight || 600;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
  let lastScene = null;
  function placeCamera(sceneData, forShot) {
    const fit = sceneData.fit || {};
    const x0 = fit.x0 != null ? fit.x0 : (sceneData.cx || 0) - 40;
    const x1 = fit.x1 != null ? fit.x1 : (sceneData.cx || 0) + 40;
    const z0 = fit.z0 != null ? fit.z0 : (sceneData.cz || 0) - 40;
    const z1 = fit.z1 != null ? fit.z1 : (sceneData.cz || 0) + 40;
    const w = Math.max(40, x1 - x0);
    const d = Math.max(40, z1 - z0);
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const inset = forShot ? 0.95 : 0.98;
    const mx = (x0 + x1) / 2;
    const mz = (z0 + z1) / 2;
    const ix0 = mx + (x0 - mx) * inset;
    const ix1 = mx + (x1 - mx) * inset;
    const iz0 = mz + (z0 - mz) * inset;
    const iz1 = mz + (z1 - mz) * inset;
    const topY = (sceneData.height || 37) + 14;
    const pitch = 0.42;
    const yaw = -0.62;
    const ty = topY * (forShot ? 0.55 : 0.5);
    const aspect = Math.max(0.42, camera.aspect || 1);
    const fov = camera.fov * Math.PI / 180;
    const tanV = Math.tan(fov / 2);
    const tanH = tanV * aspect;
    const cp = Math.cos(pitch);
    const ox = cp * Math.sin(yaw);
    const oy = Math.sin(pitch);
    const oz = cp * Math.cos(yaw);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const yx = -oy * ox / cp;
    const yy = cp;
    const yz = -oy * oz / cp;
    const margin = forShot ? 1.0 : 0.94;
    let dist = 80;
    for (const x of [ix0, ix1]) for (const z of [iz0, iz1]) for (const y of [2, topY]) {
      const vx = x - cx;
      const vy = y - ty;
      const vz = z - cz;
      const depth = vx * ox + vy * oy + vz * oz;
      const sx = vx * rx + vz * rz;
      const sy = vx * yx + vy * yy + vz * yz;
      dist = Math.max(dist, depth + Math.abs(sx) / (tanH * margin), depth + Math.abs(sy) / (tanV * margin));
    }
    dist = Math.max(70, Math.min(1800, dist));
    camera.position.set(
      cx + dist * Math.cos(pitch) * Math.sin(yaw),
      ty + dist * Math.sin(pitch),
      cz + dist * Math.cos(pitch) * Math.cos(yaw)
    );
    controls.target.set(cx, ty, cz);
    const span = Math.max(w, d, 80);
    sun.shadow.camera.left = -span;
    sun.shadow.camera.right = span;
    sun.shadow.camera.top = span;
    sun.shadow.camera.bottom = -span;
    const sd = span * 1.4;
    sun.position.set(cx + SUN_DIR[0] * sd, SUN_DIR[1] * sd, cz + SUN_DIR[2] * sd);
    sun.target.position.set(cx, 18, cz);
    scene.add(sun.target);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = sd * 2.2 + 50;
    sun.shadow.camera.updateProjectionMatrix();
    patio.scale.set(span * 0.62, span * 0.62, 1);
    patio.position.set(cx, 0.04, cz);
    ground.scale.set(span * 5, span * 5, 1);
    ground.position.set(cx, 0, cz);
    sky.position.set(cx, 0, cz);
    pavers.position.set(cx, -0.08, cz);
    scene.fog.near = dist * 1.6;
    scene.fog.far = dist * 6;
    showGrid(cx, cz, span);
    controls.update();
    // Sun position and shadow camera just moved - re-render the frozen shadow
    // map on the next frame.
    renderer.shadowMap.needsUpdate = true;
  }
  function loop() {
    if (paused || document.hidden) { frame = 0; return; }
    frame = requestAnimationFrame(loop);
    controls.update();
    renderer.render(scene, camera);
  }
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    paused = true;
    if (opts && opts.onFail) opts.onFail("context lost");
  });
  return {
    canvas,
    sync(sceneData) {
      resize();
      while (root.children.length) {
        const child = root.children[root.children.length - 1];
        child.traverse(o => { if (o.geometry) o.geometry.dispose(); });
        root.remove(child);
      }
      const parts = islandBoxes(sceneData);
      lastScene = sceneData;
      for (const part of parts) {
        let mesh;
        if (part.kind === "tube") mesh = tubeMesh(THREE, part, material(part.mat));
        else if (part.kind === "cyl") mesh = cylMesh(THREE, part, material(part.mat));
        else if (part.kind === "barrel") mesh = barrelMesh(THREE, part, material(part.mat));
        else {
          const bw = Math.max(0.4, part.w);
          const bh = Math.max(0.2, part.y1 - part.y0);
          const bd = Math.max(0.4, part.d);
          const geo = new THREE.BoxGeometry(bw, bh, bd);
          if (part.mat && FINISH_OR_COUNTER(part.mat)) tileUVs(geo, Math.max(bw, bd), bh);
          mesh = new THREE.Mesh(geo, material(part.mat));
          mesh.position.set(part.x, (part.y0 + part.y1) / 2, part.z);
        }
        if (/^(door|steel|steelDark|brushed|basin)$/.test(part.mat) && mesh.geometry.type === "BoxGeometry") {
          mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry),
            new THREE.LineBasicMaterial({ color: 0x2a2a2c, transparent: true, opacity: 0.45 })));
        }
        mesh.castShadow = part.mat !== "glass";
        mesh.receiveShadow = true;
        root.add(mesh);
      }
      const key = (sceneData.bays || []).length + ":" + Math.round(sceneData.cx) + ":" + Math.round(sceneData.cz) + ":" + sceneData.finish + ":" + sceneData.counter;
      if (key !== fitted) { placeCamera(sceneData, false); fitted = key; }
      // The island casters were just rebuilt (and this is also the first-frame
      // setup path) - re-render the frozen shadow map on the next frame.
      renderer.shadowMap.needsUpdate = true;
    },
    start() { paused = false; if (!frame) loop(); },
    stop() { paused = true; if (frame) cancelAnimationFrame(frame); frame = 0; },
    setPaused(value) { if (value) this.stop(); else this.start(); },
    dolly(factor) {
      const offset = camera.position.clone().sub(controls.target);
      offset.multiplyScalar(factor);
      const len = offset.length();
      if (len < 45 || len > 1800) return;
      camera.position.copy(controls.target).add(offset);
    },
    renderNow() { resize(); controls.update(); renderer.render(scene, camera); },
    captureFrame() {
      const pos = camera.position.clone();
      const target = controls.target.clone();
      resize();
      if (lastScene) placeCamera(lastScene, true);
      controls.update();
      renderer.render(scene, camera);
      camera.position.copy(pos);
      controls.target.copy(target);
      controls.update();
    },
    /* Render one export frame at sheet size and return it as a PNG data URL.
       The on-screen stage is phone-sized (~400x700), so the default WebGL export
       otherwise came out far smaller than the 3200x2000 plan and elevation
       sheets. Size the renderer to the sheet, widen the camera to the sheet
       aspect and re-frame the island so it fills it, render, then read
       toDataURL in the SAME JS task - no await/rAF between setSize/render and
       the read, so the non-preserveDrawingBuffer back buffer is still valid (the
       same non-black invariant captureFrame relies on). Finally restore the
       on-screen size via resize() so the live view is unchanged. The backing
       store is sheetW/H times the pixel ratio, so the caller passes the same
       fixed ratio the plan and elevation sheets use rather than the display
       ratio, and all three land at exactly the same size. */
    captureSheet(sheetW, sheetH, sheetRatio) {
      const pos = camera.position.clone();
      const target = controls.target.clone();
      const w = Math.max(2, Math.round(sheetW || 1600));
      const h = Math.max(2, Math.round(sheetH || 1000));
      /* Pin the device pixel ratio for the capture. setSize multiplies by
         the renderer's ratio, which is the display's (capped at 2, or 1.5 on
         a phone) - so without this the sheet came out 1936x1210 on a 1.21x
         monitor and 2400x1500 on a phone, while the plan and elevation
         sheets are a fixed 3200x2000. Measured, not assumed. resize() below
         restores the on-screen size under the restored ratio. */
      const keepRatio = renderer.getPixelRatio();
      if (sheetRatio) renderer.setPixelRatio(sheetRatio);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      if (lastScene) placeCamera(lastScene, true);
      controls.update();
      renderer.render(scene, camera);
      const url = canvas.toDataURL("image/png");
      camera.position.copy(pos);
      controls.target.copy(target);
      if (sheetRatio) renderer.setPixelRatio(keepRatio);
      resize();
      controls.update();
      return url;
    },
    resize
  };
}

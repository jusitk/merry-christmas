(function () {
'use strict';

/* ==========================================================================
 *  极光星愿 · 3D 粒子圣诞树
 *  A hand-rolled WebGL1 particle engine. No 3D library, no external requests.
 *  Round, analytic point sprites (additive, premultiplied) → crisp starlight,
 *  never a dark textured quad. Rebuilt for 2026 with wish postcards.
 * ========================================================================== */

const TAU = Math.PI * 2, PI = Math.PI, DEG = PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const easeInOut = t => (t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
const $ = s => document.querySelector(s);
const REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
const COARSE = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rnd = mulberry32(0x51A7EC25);
function gauss() { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v); }
function mix3(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
function colorDist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }

/* Palette · 蓝绿松针 + 金色暖光 */
const PAL = {
  dark: [0.055, 0.12, 0.42], blue: [0.12, 0.28, 0.86], teal: [0.08, 0.64, 0.72],
  ice: [0.53, 0.82, 1.0], white: [0.88, 0.95, 1.0], gold: [1.0, 0.77, 0.42],
  warm: [1.0, 0.9, 0.7], red: [1.0, 0.26, 0.31], rose: [1.0, 0.46, 0.68],
  violet: [0.62, 0.5, 1.0], cream: [0.98, 0.93, 0.82]
};

const CFG = {
  H: 8.8, R: 3.05, TY: 4.78, STAR_Y: 9.56, FOV: 46,
  SPAN_H: 11.62,
  DUST: 15200, GARLAND: 3900, ORNAMENT: 178, TRUNK: 140,
  SKY: 500, LAKE: 430, GIFT: 640, SNOW: 380, BURST: 260,
  SHAPES: ['圣诞树', '心愿星', '爱心'],
  RINGS: [
    { r: 4.55, cy: 3.10, tilt: 0.42, yaw: 0.07, speed: 0.17, n: 1080, pal: [PAL.ice, PAL.blue, PAL.white, PAL.gold] },
    { r: 5.35, cy: 1.92, tilt: -0.29, yaw: -0.05, speed: -0.11, n: 1220, pal: [PAL.gold, PAL.warm, PAL.white] },
    { r: 3.72, cy: 4.80, tilt: 0.60, yaw: 0.10, speed: 0.23, n: 960, pal: [PAL.rose, PAL.ice, PAL.violet, PAL.white] }
  ]
};

const state = {
  ready: false, booted: false, time: 0, dt: 0, frames: 0, lastT: 0, fps: 60, slowT: 0, fastT: 0,
  reduced: REDUCED, coarse: COARSE, stacked: false, compact: false, width: 0, height: 0,
  shape: 0, shapeTarget: 0, azimuth: 0.46, azimuthTarget: 0.46, azimuthVel: 0, polar: 1.48, polarTarget: 1.48,
  zoom: 1, zoomTarget: 1, light: 0.3, lightTarget: 0.3, igniteCount: 0, waveAge: 99, waveStrength: 0,
  starPulse: 0, snowOn: true, musicOn: false, overlay: null, paused: false, hidden: false,
  lastInteract: 0, pointerDown: false, dragging: false, hoverHot: false,
  quality: 2, dpr: 1, pixelRatioCap: 1.5, maxPixels: 2200000, engine: 'webgl', fallbackPoster: false,
  burstActive: 0, posterDirty: true, fontsReady: false,
  geo: null
};

const view = {
  w: 0, h: 0, dpr: 1, cw: 0, ch: 0, aspect: 1, tanY: 1, tanX: 1, f: 1, px: 1,
  shiftX: 0, shiftY: 0, fitDist: 16.4, fitScale: 60, horizon: 0.55, baseUv: [0.5, 0.3], moonUv: [0.745, 0.815],
  moonVis: 1, compactK: 0
};
const cam = {
  ex: 0, ey: 6, ez: 16, tx: 0, ty: CFG.TY, tz: 0, dist: 16,
  fx: 0, fy: 0, fz: 1, rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0
};
const M = { view: new Float32Array(16), proj: new Float32Array(16), vp: new Float32Array(16) };

function mat4Mul(o, a, b) {
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    o[c * 4]     = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3;
    o[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3;
    o[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    o[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
}

function updateCamera(dt) {
  if (dt > 0) {
    const k = 1 - Math.exp(-dt * 7.5), k2 = 1 - Math.exp(-dt * 5.5);
    state.azimuth += (state.azimuthTarget - state.azimuth) * k;
    state.polar += (state.polarTarget - state.polar) * k2;
    state.zoom += (state.zoomTarget - state.zoom) * k2;
  } else {
    state.azimuth = state.azimuthTarget; state.polar = state.polarTarget; state.zoom = state.zoomTarget;
  }
  const TY = CFG.TY;
  const sp = Math.sin(state.polar), cp = Math.cos(state.polar), sa = Math.sin(state.azimuth), ca = Math.cos(state.azimuth);
  const dist = view.fitDist * state.zoom;
  cam.dist = dist;
  cam.ex = dist * sp * sa; cam.ey = TY + dist * cp; cam.ez = dist * sp * ca;
  cam.tx = 0; cam.ty = TY; cam.tz = 0;
  let fx = -cam.ex, fy = TY - cam.ey, fz = -cam.ez;
  let l = 1 / Math.hypot(fx, fy, fz); fx *= l; fy *= l; fz *= l;
  let rx = -fz, ry = 0, rz = fx;
  l = 1 / Math.hypot(rx, ry, rz); rx *= l; rz *= l;
  // u = r × f
  const ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;
  cam.fx = fx; cam.fy = fy; cam.fz = fz; cam.rx = rx; cam.ry = 0; cam.rz = rz; cam.ux = ux; cam.uy = uy; cam.uz = uz;
  const vm = M.view;
  vm[0] = rx; vm[1] = ux; vm[2] = fx; vm[3] = 0;
  vm[4] = 0;  vm[5] = uy; vm[6] = fy; vm[7] = 0;
  vm[8] = rz; vm[9] = uz; vm[10] = fz; vm[11] = 0;
  vm[12] = -(rx * cam.ex + rz * cam.ez);
  vm[13] = -(ux * cam.ex + uy * cam.ey + uz * cam.ez);
  vm[14] = -(fx * cam.ex + fy * cam.ey + fz * cam.ez);
  vm[15] = 1;
  const pm = M.proj, f = view.f, near = 0.1, far = 160;
  pm.fill(0);
  pm[0] = f / view.aspect; pm[5] = f;
  pm[8] = view.shiftX; pm[9] = view.shiftY;
  pm[10] = (far + near) / (far - near); pm[11] = 1; pm[14] = -2 * far * near / (far - near);
  mat4Mul(M.vp, pm, vm);

  // horizon line & tree-base glow point in uv coordinates (0..1, y up) for the sky shader
  const zz = Math.hypot(cam.ex, cam.ez) || 1;
  const tmp = [0, 0, 0];
  project(cam.ex - (cam.ex / zz) * 80, cam.ey, cam.ez - (cam.ez / zz) * 80, tmp);
  view.horizon = tmp[1] / view.h;
  project(0, 0.06, 0, tmp);
  view.baseUv[0] = tmp[0] / view.w; view.baseUv[1] = 1 - tmp[1] / view.h;
}

const _proj = [0, 0, 0];
function project(x, y, z, out) {
  const m = M.vp;
  const cx = m[0] * x + m[4] * y + m[8] * z + m[12];
  const cy = m[1] * x + m[5] * y + m[9] * z + m[13];
  const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
  if (cw <= 0.001) return null;
  const iw = 1 / cw;
  out[0] = (cx * iw * 0.5 + 0.5) * view.w;
  out[1] = (0.5 - cy * iw * 0.5) * view.h;
  out[2] = cw;
  return out;
}

/** Build a world-space ray from CSS pixel coordinates. out = [ox,oy,oz,dx,dy,dz] (dir normalised) */
function rayFromScreen(px, py, out) {
  const nx = (px / view.w) * 2 - 1 - view.shiftX;
  const ny = 1 - (py / view.h) * 2 - view.shiftY;
  let dx = cam.fx + cam.rx * nx * view.tanX + cam.ux * ny * view.tanY;
  let dy = cam.fy + cam.ry * nx * view.tanX + cam.uy * ny * view.tanY;
  let dz = cam.fz + cam.rz * nx * view.tanX + cam.uz * ny * view.tanY;
  const l = 1 / Math.hypot(dx, dy, dz);
  out[0] = cam.ex; out[1] = cam.ey; out[2] = cam.ez;
  out[3] = dx * l; out[4] = dy * l; out[5] = dz * l;
  return out;
}

/** Ray vs the tree cone (apex (0,H,0), base radius R at y=0). */
function rayHitsTree(px, py) {
  const ray = [0, 0, 0, 0, 0, 0]; rayFromScreen(px, py, ray);
  if (state.shapeTarget !== 0 || state.shape > 0.25) {
    // in star/heart shapes: generous screen-space disk around the shape centre
    const c = [0, 0, 0]; project(0, 5.0, 0, c);
    const rr = (state.stacked ? 0.27 : 0.18) * Math.min(view.w, view.h);
    return Math.hypot(px - c[0], py - c[1]) < rr;
  }
  const ox = ray[0], oy = ray[1] - CFG.H, oz = ray[2], dx = ray[3], dy = ray[4], dz = ray[5];
  // x² + z² = (R/H)² (H − y)² ; let u = y − H (negative inside), radius = −k u
  const k = CFG.R / CFG.H;
  const a = dx * dx + dz * dz - k * k * dy * dy;
  const b = 2 * (ox * dx + oz * dz - k * k * oy * dy);
  const c = ox * ox + oz * oz - k * k * oy * oy;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return false;
  const sq = Math.sqrt(disc);
  for (const sgn of [-1, 1]) {
    const t = (-b + sgn * sq) / (2 * a);
    if (t > 0.01) {
      const y = ray[1] + dy * t;
      if (y > -0.1 && y < CFG.H + 0.15) return true;
    }
  }
  return false;
}

function measureLayout(w, h) {
  const stacked = w < 760 || (w < 1050 && (w / h) < 1.15);
  const compact = !stacked && h < 560;
  return { stacked, compact };
}

/** Fit the scene between the top bar, hero copy and the bottom switch. */
function computeFit() {
  const w = view.w, h = view.h;
  let scale, cx, cy;
  if (state.stacked) {
    const hero = $('#hero').getBoundingClientRect();
    const dock = $('#shapeSwitch').getBoundingClientRect();
    const top = Math.max(hero.bottom + 4, 60);
    const bottom = Math.max(top + 170, dock.top - 2);
    scale = (bottom - top) / CFG.SPAN_H;
    cx = w * 0.5;
    cy = (top + bottom) * 0.5;
  } else if (state.compact) {
    const top = 48, bottom = h - 50;
    scale = (bottom - top) / CFG.SPAN_H;
    cx = w * 0.5; cy = (top + bottom) * 0.5;
  } else {
    const top = 68, bottom = h - 70;
    scale = (bottom - top) / CFG.SPAN_H;
    cx = w * 0.5 + w * (w >= 1180 ? 0.118 : 0.105);
    cy = (top + bottom) * 0.5;
  }
  view.fitScale = scale;
  view.fitDist = view.f * (h / 2) / scale;
  view.shiftX = 2 * cx / w - 1;
  view.shiftY = 1 - 2 * cy / h;
  view.moonVis = (state.stacked || state.compact) ? 0 : 1;
}

/* Exposed below (same closure): geometry, webgl, poster, audio, wishes, app. */

/* ==========================================================================
 *  Geometry · every particle is born here as plain arrays (no textures)
 * ========================================================================== */
const GEO = { tree: null, ring: null, ambient: null, snow: null, total: 0, counts: {} };

function tierFactor(hf) {
  const t = (hf * 5.2 + 0.12) % 1;
  return (1 - 0.15 * t) * (1 + 0.055 * Math.sin(hf * 24 + 0.5));
}

function genTree() {
  const n = CFG.DUST + CFG.GARLAND + CFG.ORNAMENT + CFG.TRUNK;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 4), info = new Float32Array(n * 4);
  const starPos = new Float32Array(n * 3), heartPos = new Float32Array(n * 3);
  let i = 0;

  // ---- blue-spruce needles: dusty, spiral-branching cone ----
  for (let k = 0; k < CFG.DUST; k++, i++) {
    const hf = Math.pow(rnd(), 1.16) * 0.985;
    const y = hf * CFG.H;
    const rb = CFG.R * (1 - hf) * tierFactor(hf);
    let th, rr;
    if (rnd() < 0.62) {
      th = Math.floor(rnd() * 6) * TAU / 6 + hf * 5.6 + gauss() * 0.14;
      rr = rb * (0.70 + 0.30 * Math.pow(rnd(), 0.7));
    } else {
      th = rnd() * TAU;
      rr = rb * (0.26 + 0.74 * Math.pow(rnd(), 0.52));
    }
    let tip = false;
    if (rnd() < 0.115) { rr = rb * (0.985 + 0.02 * rnd()); tip = true; }
    pos[i * 3] = Math.cos(th) * rr;
    pos[i * 3 + 1] = y + gauss() * 0.035;
    pos[i * 3 + 2] = Math.sin(th) * rr;

    const q = rnd();
    let c;
    if (q < 0.10) c = mix3(PAL.gold, PAL.warm, rnd());
    else if (q < 0.27) c = mix3(PAL.ice, PAL.white, rnd());
    else if (q < 0.68) c = mix3(PAL.teal, PAL.blue, rnd());
    else c = mix3(PAL.dark, PAL.blue, rnd());
    if (tip) c = mix3(c, PAL.ice, 0.30);
    col[i * 4] = c[0]; col[i * 4 + 1] = c[1]; col[i * 4 + 2] = c[2];
    col[i * 4 + 3] = (0.30 + rnd() * 0.38) * (tip ? 1.25 : 1.0) * (0.82 + 0.28 * (1 - hf));
    info[i * 4] = (tip ? 0.060 : 0.036) + rnd() * (tip ? 0.045 : 0.042);   // world size
    info[i * 4 + 1] = rnd() * TAU;                                             // twinkle phase
    info[i * 4 + 2] = 0.25 + rnd() * 0.5;                                     // twinkle amount
    info[i * 4 + 3] = 0;                                                       // kind: needles
  }

  // ---- spiral garland ribbons ----
  for (let k = 0; k < CFG.GARLAND; k++, i++) {
    const hf = rnd() * 0.982;
    const base = CFG.R * (1 - hf) * tierFactor(hf);
    const strand = rnd() < 0.5 ? 0 : 1;
    const th = hf * TAU * 2.05 + strand * PI + 0.35 * Math.sin(hf * TAU * 2.2);
    const rr = base * (1.015 + 0.025 * Math.sin(hf * 71) + gauss() * 0.014);
    const bead = (k % 23 === 4);
    pos[i * 3] = Math.sin(th) * rr;
    pos[i * 3 + 1] = hf * CFG.H + 0.05 + gauss() * 0.035;
    pos[i * 3 + 2] = Math.cos(th) * rr;
    const q = rnd();
    let c = q < 0.52 ? mix3(PAL.gold, PAL.warm, rnd()) : q < 0.85 ? PAL.warm : mix3(PAL.ice, PAL.white, rnd());
    if (bead) c = mix3(PAL.warm, PAL.white, rnd() * 0.6);
    col[i * 4] = c[0]; col[i * 4 + 1] = c[1]; col[i * 4 + 2] = c[2];
    col[i * 4 + 3] = bead ? 0.98 : 0.52 + rnd() * 0.38;
    info[i * 4] = bead ? 0.085 + rnd() * 0.055 : 0.034 + rnd() * 0.032;
    info[i * 4 + 1] = rnd() * TAU;
    info[i * 4 + 2] = bead ? 0.25 : 0.35 + rnd() * 0.5;
    info[i * 4 + 3] = 1;                                                       // kind: garland
  }

  // ---- bright glowing baubles ----
  const ornPal = [PAL.gold, PAL.gold, PAL.red, PAL.red, PAL.ice, PAL.ice, PAL.cream, PAL.rose, PAL.violet, PAL.teal];
  for (let k = 0; k < CFG.ORNAMENT; k++, i++) {
    const hf = 0.075 + Math.pow(rnd(), 0.82) * 0.86;
    const base = CFG.R * (1 - hf) * tierFactor(hf);
    const th = rnd() * TAU;
    const rr = base * (1.0 + 0.015 * rnd()) + 0.035;
    pos[i * 3] = Math.cos(th) * rr;
    pos[i * 3 + 1] = hf * CFG.H;
    pos[i * 3 + 2] = Math.sin(th) * rr;
    const c = ornPal[Math.floor(rnd() * ornPal.length)];
    col[i * 4] = c[0]; col[i * 4 + 1] = c[1]; col[i * 4 + 2] = c[2];
    col[i * 4 + 3] = 0.78 + rnd() * 0.2;
    info[i * 4] = 0.15 + Math.pow(rnd(), 1.4) * 0.15;
    info[i * 4 + 1] = rnd() * TAU;
    info[i * 4 + 2] = 0.16 + rnd() * 0.3;
    info[i * 4 + 3] = 2;                                                       // kind: bauble
  }

  // ---- trunk ----
  for (let k = 0; k < CFG.TRUNK; k++, i++) {
    pos[i * 3] = gauss() * 0.07;
    pos[i * 3 + 1] = rnd() * 1.15;
    pos[i * 3 + 2] = gauss() * 0.07;
    const c = mix3(PAL.dark, PAL.gold, 0.28);
    col[i * 4] = c[0]; col[i * 4 + 1] = c[1]; col[i * 4 + 2] = c[2]; col[i * 4 + 3] = 0.32;
    info[i * 4] = 0.04 + rnd() * 0.04; info[i * 4 + 1] = rnd() * TAU; info[i * 4 + 2] = 0.1; info[i * 4 + 3] = 3;
  }

  // ---- morph targets: a filled five-point star & a plump heart ----
  const outer = 3.32, inner = 1.38, scy = 5.02;
  const sv = [];
  for (let k = 0; k < 10; k++) { const a = PI / 2 + k * TAU / 10, r = (k % 2 === 0) ? outer : inner; sv.push([Math.cos(a) * r, Math.sin(a) * r]); }
  const insideStar = (x, y) => {
    let ins = false;
    for (let a = 0, b = 9; a < 10; b = a++) {
      const xi = sv[a][0], yi = sv[a][1], xj = sv[b][0], yj = sv[b][1];
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) ins = !ins;
    }
    return ins;
  };
  for (let k = 0; k < n; k++) {
    let x = 0, y = 0, tries = 0;
    do { x = (rnd() * 2 - 1) * outer; y = (rnd() * 2 - 1) * outer; tries++; } while (!insideStar(x, y) && tries < 80);
    const dt = Math.min(1, Math.hypot(x, y) / outer);
    starPos[k * 3] = x * 0.985;
    starPos[k * 3 + 1] = scy + y * 0.985 + 0.18;
    starPos[k * 3 + 2] = (rnd() * 2 - 1) * 0.58 * (0.36 + 0.64 * (1 - dt));

    const t = rnd() * TAU, rr = Math.sqrt(rnd()) * 0.99, hs = 0.196;
    heartPos[k * 3] = 16 * Math.pow(Math.sin(t), 3) * hs * rr;
    heartPos[k * 3 + 1] = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * hs * rr + 5.02 + 0.5;
    heartPos[k * 3 + 2] = (rnd() * 2 - 1) * 0.52 * (1 - 0.42 * rr);
  }

  GEO.tree = { n, pos, starPos, heartPos, col, info };
}

function genRings() {
  let n = 0; for (const r of CFG.RINGS) n += r.n;
  const orbit = new Float32Array(n * 4), meta = new Float32Array(n * 4), col = new Float32Array(n * 4), yaw = new Float32Array(n);
  let i = 0;
  for (const R of CFG.RINGS) {
    const st = Math.sin(R.tilt), ct = Math.cos(R.tilt);
    for (let k = 0; k < R.n; k++, i++) {
      const bead = (k % 89 === 11);
      const rr = R.r + gauss() * 0.052;
      orbit[i * 4] = rr; orbit[i * 4 + 1] = R.cy + gauss() * 0.048; orbit[i * 4 + 2] = st; orbit[i * 4 + 3] = ct;
      meta[i * 4] = rnd() * TAU;
      meta[i * 4 + 1] = R.speed * (0.965 + 0.07 * rnd());
      meta[i * 4 + 2] = bead ? 0.095 + rnd() * 0.065 : 0.028 + rnd() * 0.024;
      meta[i * 4 + 3] = rnd() * TAU;
      let c = R.pal[Math.floor(rnd() * R.pal.length)];
      c = mix3(c, PAL.white, rnd() * 0.22);
      if (bead) c = mix3(PAL.warm, PAL.white, rnd() * 0.55);
      col[i * 4] = c[0]; col[i * 4 + 1] = c[1]; col[i * 4 + 2] = c[2];
      col[i * 4 + 3] = bead ? 0.95 : 0.36 + rnd() * 0.42;
      yaw[i] = R.yaw * (0.9 + 0.2 * rnd());
    }
  }
  GEO.ring = { n, orbit, meta, col, yaw };
}

function genAmbient() {
  const n = CFG.SKY + CFG.LAKE + CFG.GIFT;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 4), meta = new Float32Array(n * 4);
  let i = 0;
  const push = (x, y, z, c, a, size, amp, speed) => {
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    col[i * 4] = c[0]; col[i * 4 + 1] = c[1]; col[i * 4 + 2] = c[2]; col[i * 4 + 3] = a;
    meta[i * 4] = size; meta[i * 4 + 1] = rnd() * TAU; meta[i * 4 + 2] = speed; meta[i * 4 + 3] = amp;
    i++;
  };
  // distant stars · a huge dome of tiny lights
  for (let k = 0; k < CFG.SKY; k++) {
    const az = rnd() * TAU, el = 0.04 + Math.pow(rnd(), 0.85) * (PI / 2 - 0.08), rad = 40 + rnd() * 30;
    const q = rnd(); let c = q < 0.78 ? mix3(PAL.ice, PAL.white, rnd()) : q < 0.9 ? PAL.gold : PAL.teal;
    push(Math.cos(el) * Math.cos(az) * rad, Math.sin(el) * rad, Math.cos(el) * Math.sin(az) * rad,
      c, 0.28 + rnd() * 0.55, 0.05 + Math.pow(rnd(), 2.1) * 0.15, 0.35 + rnd() * 0.55, 0.35 + rnd() * 1.25);
  }
  // glints on the frozen lake
  for (let k = 0; k < CFG.LAKE; k++) {
    const rr = 3.0 + Math.pow(rnd(), 0.72) * 11.5, th = rnd() * TAU;
    const q = rnd(); let c = q < 0.46 ? PAL.ice : q < 0.72 ? PAL.gold : q < 0.9 ? PAL.white : PAL.teal;
    push(Math.cos(th) * rr, 0.018 + rnd() * 0.02, Math.sin(th) * rr,
      c, 0.20 + rnd() * 0.42, 0.034 + Math.pow(rnd(), 1.6) * 0.065, 0.4 + rnd() * 0.5, 0.3 + rnd() * 1.1);
  }
  // gift boxes · dotted wrapping paper, ribbons & bows
  const boxes = [
    { x: -2.28, z: 1.05, w: 0.64, h: 0.50, d: 0.56, c: PAL.teal, side: true },
    { x: -1.46, z: 1.72, w: 0.34, h: 0.30, d: 0.32, c: PAL.gold },
    { x: 1.28, z: 2.02, w: 0.54, h: 0.44, d: 0.50, c: PAL.cream },
    { x: 2.12, z: 1.22, w: 0.66, h: 0.56, d: 0.58, c: PAL.red, side: true }
  ];
  const rem = CFG.GIFT;
  const weights = [0.24, 0.12, 0.25, 0.39];
  const alloc = weights.map(w => Math.floor(rem * w)); alloc[0] += rem - alloc.reduce((a, b) => a + b, 0);
  for (let bi = 0; bi < boxes.length; bi++) {
    const b = boxes[bi], N = alloc[bi], y0 = 0.03;
    const colC = [b.c[0], b.c[1], b.c[2]];
    // wrapping paper: random points on the top & four sides
    const faceN = Math.round(N * 0.58);
    for (let k = 0; k < faceN; k++) {
      const f = rnd(); let x, y, z;
      if (f < 0.28) { x = b.x + (rnd() - 0.5) * b.w; z = b.z + (rnd() - 0.5) * b.d; y = y0 + b.h; }
      else if (f < 0.37) { x = b.x + (rnd() - 0.5) * b.w; z = b.z + (rnd() - 0.5) * b.d; y = y0; }
      else {
        const sd = Math.floor(rnd() * 4);
        if (sd === 0) { x = b.x - b.w / 2; z = b.z + (rnd() - 0.5) * b.d; }
        else if (sd === 1) { x = b.x + b.w / 2; z = b.z + (rnd() - 0.5) * b.d; }
        else if (sd === 2) { x = b.x + (rnd() - 0.5) * b.w; z = b.z - b.d / 2; }
        else { x = b.x + (rnd() - 0.5) * b.w; z = b.z + b.d / 2; }
        y = y0 + rnd() * b.h;
      }
      const cc = mix3(colC, PAL.white, rnd() * 0.2);
      push(x, y, z, cc, 0.24 + rnd() * 0.26, 0.035 + rnd() * 0.028, 0.08 + rnd() * 0.18, 0.25 + rnd() * 0.5);
    }
    // edges
    const ex = b.w / 2, ez = b.d / 2;
    for (let k = 0; k < Math.round(N * 0.12); k++) {
      const sd = Math.floor(rnd() * 4), t = rnd(), yy = rnd() < 0.25 ? b.h : rnd() * b.h;
      let x = b.x + (sd === 0 ? -ex : sd === 1 ? ex : (t - 0.5) * b.w);
      let z = b.z + (sd === 2 ? -ez : sd === 3 ? ez : (t - 0.5) * b.d);
      push(x, y0 + yy, z, mix3(colC, PAL.white, 0.42), 0.56 + rnd() * 0.25, 0.042 + rnd() * 0.025, 0.05, 0.3);
    }
    // golden ribbon bands · vertical on 4 sides + a cross on the lid
    const rw = Math.min(b.w, b.d) * 0.16;
    for (let k = 0; k < Math.round(N * 0.24); k++) {
      const sd = Math.floor(rnd() * 5); let x, y, z;
      if (sd < 4) {
        y = y0 + rnd() * b.h;
        if (sd === 0) { x = b.x + (rnd() - 0.5) * rw; z = b.z + ez; }
        else if (sd === 1) { x = b.x + (rnd() - 0.5) * rw; z = b.z - ez; }
        else if (sd === 2) { x = b.x + ex; z = b.z + (rnd() - 0.5) * rw; }
        else { x = b.x - ex; z = b.z + (rnd() - 0.5) * rw; }
      } else {
        y = y0 + b.h; const q = rnd();
        if (q < 0.5) { x = b.x + (rnd() - 0.5) * rw; z = b.z + (rnd() - 0.5) * b.d; }
        else { x = b.x + (rnd() - 0.5) * b.w; z = b.z + (rnd() - 0.5) * rw; }
      }
      push(x, y, z, mix3(PAL.gold, PAL.warm, rnd()), 0.75 + rnd() * 0.22, 0.05 + rnd() * 0.032, 0.12, 0.4);
    }
    // bow loops on top
    const topY = y0 + b.h + 0.045;
    const bowN = N - faceN - Math.round(N * 0.12) - Math.round(N * 0.24);
    for (let k = 0; k < Math.max(0, bowN); k++) {
      const loop = k % 2 ? 1 : -1, t = rnd() * TAU;
      const x = b.x + loop * (0.115 * b.w + 0.13 * b.w * Math.cos(t));
      const y = topY + 0.10 * b.w * Math.sin(t) + 0.02;
      const z = b.z + gauss() * 0.028 * b.w;
      push(x, y, z, mix3(PAL.gold, PAL.cream, rnd() * 0.4), 0.84 + rnd() * 0.14, 0.045 + rnd() * 0.03, 0.15, 0.4);
    }
  }
  GEO.ambient = { n: i, pos, col, meta };
}

function genSnow() {
  const n = CFG.SNOW;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 4), meta = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (rnd() * 2 - 1) * 8.0;
    pos[i * 3 + 1] = -0.2 + rnd() * 11.6;
    pos[i * 3 + 2] = (rnd() * 2 - 1) * 5.8;
    const c = mix3(PAL.white, PAL.ice, rnd() * 0.45);
    col[i * 4] = c[0]; col[i * 4 + 1] = c[1]; col[i * 4 + 2] = c[2];
    col[i * 4 + 3] = 0.40 + rnd() * 0.42;
    meta[i * 4] = 0.04 + rnd() * 0.06;
    meta[i * 4 + 1] = rnd() * TAU;
    meta[i * 4 + 2] = 0.35 + rnd() * 0.65;
    meta[i * 4 + 3] = 0.18 + rnd() * 0.32;
  }
  GEO.snow = { n, pos, col, meta };
}

function genAllGeometry() {
  rnd = mulberry32(0x51A7EC25);
  genTree(); genRings(); genAmbient(); genSnow();
  GEO.counts = { needles: CFG.DUST, garland: CFG.GARLAND, baubles: CFG.ORNAMENT, trunk: CFG.TRUNK, rings: GEO.ring.n, sky: CFG.SKY, lake: CFG.LAKE, gifts: CFG.GIFT, snow: CFG.SNOW };
  GEO.total = GEO.tree.n + GEO.ring.n + GEO.ambient.n + GEO.snow.n;
}

/* ==========================================================================
 *  WebGL1 renderer · analytic round points, additive blending, opaque canvas
 * ========================================================================== */
let gl = null, glInfo = { renderer: '', vendor: '' };
let programs = {}, buffers = {}, quadSky = null, quadStar = null;
let burstData = null;

const POINT_FS = `
precision highp float;
varying vec4 vCol;
varying float vKind;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r = length(q);
  if (r >= 1.0) discard;
  float win = 1.0 - smoothstep(0.62, 1.0, r);
  float soft = exp(-r * r * 3.4) * win;
  float core = exp(-r * r * 7.5) * win;
  float prof = (vKind > 1.5 && vKind < 2.5) ? (soft * 0.55 + core * 1.05) : soft;
  gl_FragColor = vec4(vCol.rgb * vCol.a * prof, 1.0);
}`;

const SKY_VS = `
attribute vec2 aPos; varying vec2 vUv;
void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

const SKY_FS = `
precision highp float;
varying vec2 vUv;
uniform float uTime, uAspect, uHorizon, uMoonVis, uAurora;
uniform vec2 uBase, uMoon;
void main() {
  vec2 uv = vUv;
  float hz = clamp(uHorizon, 0.08, 0.92);
  vec3 deep = vec3(0.003, 0.010, 0.027);
  vec3 mid  = vec3(0.012, 0.040, 0.104);
  vec3 low  = vec3(0.030, 0.105, 0.185);
  float above = smoothstep(hz - 0.05, hz + 0.42, uv.y);
  vec3 col = mix(low, mix(mid, deep, smoothstep(hz + 0.12, 1.0, uv.y)), above);
  float below = smoothstep(hz + 0.012, hz - 0.035, uv.y);
  vec3 lake = mix(vec3(0.024, 0.076, 0.122), vec3(0.003, 0.012, 0.030), smoothstep(hz, 0.0, uv.y));
  float rip = 0.5 + 0.5 * sin(uv.y * 250.0 + sin(uv.x * 28.0 + uTime * 0.14) * 2.0);
  lake += vec3(0.020, 0.048, 0.070) * rip * 0.16 * smoothstep(hz, 0.16, uv.y);
  col = mix(col, lake, below);
  col += vec3(0.15, 0.32, 0.44) * exp(-abs(uv.y - hz) * 120.0) * 0.26;
  vec2 d = (uv - uBase) * vec2(uAspect, 1.0);
  col += vec3(0.030, 0.19, 0.23) * exp(-dot(d, d) * 30.0) * below * 0.62;
  // moon
  vec2 m = (uv - uMoon) * vec2(uAspect, 1.0);
  float mr = length(m) / 0.050;
  float moon = smoothstep(1.025, 0.965, mr) * uMoonVis;
  float limb = pow(max(0.0, 1.0 - mr * mr), 0.42);
  float mare = 0.5 + 0.25 * sin(m.x * 70.0 + 1.1) * sin(m.y * 64.0 - 0.6) + 0.25 * sin((m.x + m.y) * 95.0 + 0.4);
  vec3 mc = mix(vec3(0.42, 0.54, 0.80), vec3(0.82, 0.90, 1.0), limb) * (0.72 + 0.28 * limb) * (0.84 + 0.16 * mare);
  col = mix(col, mc, moon);
  col += vec3(0.24, 0.38, 0.64) * exp(-mr * mr * 1.5) * 0.10 * uMoonVis;
  // soft aurora curtains · wide flowing ribbons, a few sines, very cheap
  float ay = clamp((uv.y - hz) / max(1.0 - hz, 0.001), 0.0, 1.0);
  float n1 = sin(uv.x * 3.4 + uTime * 0.045 + sin(uv.x * 5.6 + uTime * 0.03) * 1.1);
  float n2 = sin(uv.x * 2.1 - uTime * 0.035 + 1.3 + sin(uv.x * 3.3 + 1.0) * 0.6);
  float b1 = exp(-pow((ay - (0.43 + 0.075 * n1 + 0.03 * n2)) * 5.4, 2.0));
  float b2 = exp(-pow((ay - (0.64 + 0.06 * n2 - 0.035 * n1)) * 6.6, 2.0));
  float streak = 0.72 + 0.20 * sin(uv.x * 36.0 + uTime * 0.10 + sin(uv.x * 9.0) * 1.5) + 0.08 * sin(uv.x * 83.0 + uTime * 0.14);
  float k = (1.0 - below) * smoothstep(0.12, 0.42, ay) * (1.0 - smoothstep(0.80, 1.0, ay)) * uAurora;
  col += (vec3(0.018, 0.22, 0.20) * b1 * 0.30 + vec3(0.030, 0.085, 0.34) * b2 * 0.17 + vec3(0.15, 0.07, 0.34) * b1 * b2 * 0.34) * streak * k;
  gl_FragColor = vec4(col, 1.0);
}`;

const TREE_VS = `
precision highp float;
attribute vec3 aPos; attribute vec3 aStar; attribute vec3 aHeart; attribute vec4 aCol; attribute vec4 aInfo;
uniform mat4 uVP;
uniform float uTime, uPx, uShape, uMirror, uLight, uWavePos, uWaveStrength, uMaxPoint;
varying vec4 vCol; varying float vKind;
const float PI = 3.14159265;
vec3 rotY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
void main() {
  float sh = clamp(uShape, 0.0, 2.0);
  float w; vec3 p;
  if (sh <= 1.0) { w = sh; p = mix(aPos, aStar, w); } else { w = sh - 1.0; p = mix(aStar, aHeart, w); }
  float tri = sin(w * PI);
  if (sh > 0.0001 && sh < 1.9999) { p = rotY(p, tri * (sh < 1.0 ? 0.55 : -0.55)); p.y += tri * 0.18; }
  float lum = dot(aCol.rgb, vec3(0.24, 0.58, 0.18));
  vec3 gold = mix(vec3(1.0, 0.62, 0.28), vec3(1.0, 0.85, 0.58), lum);
  vec3 rose = mix(vec3(0.92, 0.24, 0.42), vec3(1.0, 0.62, 0.72), lum);
  vec3 c = aCol.rgb;
  if (sh <= 1.0) c = mix(c, gold * (0.75 + lum), w * 0.86);
  else c = mix(mix(c, gold * (0.75 + lum), 0.86), rose * (0.8 + lum), w);
  float size = aInfo.x;
  float kind = aInfo.w;
  if (kind > 0.5 && kind < 1.5) size *= mix(1.0, 0.78, clamp(sh, 0.0, 1.0) + max(0.0, sh - 1.0));
  if (kind > 1.5) size *= mix(1.0, 0.34, clamp(sh, 0.0, 2.0));
  float tw = 1.0 - aInfo.z + aInfo.z * (0.5 + 0.5 * sin(uTime * (0.8 + aInfo.z * 1.7) + aInfo.y + p.y * 0.35));
  float bright = 1.0;
  if (uWaveStrength > 0.001) {
    float delay = p.y * 0.34 + atan(p.z, p.x) * 0.11;
    float front = uWavePos - delay;
    float wv = smoothstep(0.0, 0.35, front) * exp(-front * 1.15);
    bright += wv * uWaveStrength * 1.7;
  }
  bright *= 0.86 + uLight * 0.55;
  float fade = 1.0;
  if (uMirror > 0.5) {
    float oy = p.y;
    p.y = -p.y - 0.03;
    fade = (1.0 - smoothstep(1.25, 4.6, oy)) * step(0.02, oy) * 0.30;
    size *= 0.9; tw *= 0.75;
  }
  vec4 clip = uVP * vec4(p, 1.0);
  gl_Position = clip;
  gl_PointSize = clamp(size * uPx / max(clip.w, 0.001), 1.0, uMaxPoint);
  vCol = vec4(c, aCol.a * bright * tw * fade);
  vKind = kind;
}`;

const RING_VS = `
precision highp float;
attribute vec4 aOrbit; attribute vec4 aMeta; attribute vec4 aCol; attribute float aYaw;
uniform mat4 uVP; uniform float uTime, uPx, uLight, uHide;
varying vec4 vCol; varying float vKind;
void main() {
  float yaw = uTime * aYaw + 0.45;
  float st = aOrbit.z, ct = aOrbit.w, cyw = cos(yaw), syw = sin(yaw);
  vec3 e1 = vec3(cyw, 0.0, -syw);
  vec3 e2 = vec3(-st * syw, ct, st * cyw);
  float ang = aMeta.x + uTime * aMeta.y;
  vec3 p = vec3(0.0, aOrbit.y, 0.0) + aOrbit.x * (cos(ang) * e1 + sin(ang) * e2);
  vec4 clip = uVP * vec4(p, 1.0);
  gl_Position = clip;
  gl_PointSize = clamp(aMeta.z * uPx / max(clip.w, 0.001), 1.0, 18.0);
  float tw = 0.72 + 0.28 * sin(uTime * (0.5 + aMeta.y * 2.2) + aMeta.w + ang * 1.5);
  vCol = vec4(aCol.rgb, aCol.a * tw * (0.85 + uLight * 0.4) * (1.0 - uHide));
  vKind = 0.0;
}`;

const AMBIENT_VS = `
precision highp float;
attribute vec3 aPos; attribute vec4 aCol; attribute vec4 aMeta;
uniform mat4 uVP; uniform float uTime, uPx, uLight, uKindPass, uHide;
varying vec4 vCol; varying float vKind;
void main() {
  vec4 clip = uVP * vec4(aPos, 1.0);
  gl_Position = clip;
  gl_PointSize = clamp(aMeta.x * uPx / max(clip.w, 0.001), 1.0, 18.0);
  float tw = 1.0 - aMeta.w + aMeta.w * (0.5 + 0.5 * sin(uTime * (0.4 + aMeta.z * 1.3) + aMeta.y));
  vCol = vec4(aCol.rgb, aCol.a * tw * (0.88 + uLight * 0.28) * (1.0 - uHide));
  vKind = uKindPass;
}`;

const SNOW_VS = `
precision highp float;
attribute vec3 aPos; attribute vec4 aCol; attribute vec4 aMeta;
uniform mat4 uVP; uniform float uTime, uPx;
varying vec4 vCol; varying float vKind;
void main() {
  float y = mod(aPos.y - uTime * aMeta.z * 0.44, 11.6) - 0.2;
  vec3 p = vec3(
    aPos.x + sin(uTime * 0.37 + aMeta.y) * aMeta.w + sin(uTime * 0.13 + aMeta.y * 2.0) * 0.25,
    y,
    aPos.z + cos(uTime * 0.31 + aMeta.y) * aMeta.w * 0.55
  );
  vec4 clip = uVP * vec4(p, 1.0);
  gl_Position = clip;
  gl_PointSize = clamp(aMeta.x * uPx / max(clip.w, 0.001), 1.0, 11.0);
  float edge = smoothstep(0.0, 0.7, y + 0.2) * (1.0 - smoothstep(10.6, 11.4, y));
  vCol = vec4(aCol.rgb, aCol.a * edge * 0.9);
  vKind = 0.0;
}`;

const STAR_VS = `
attribute vec2 aCorner; uniform vec2 uCenter, uHalf; varying vec2 vQ;
void main() { vQ = aCorner; gl_Position = vec4(uCenter + aCorner * uHalf, 0.0, 1.0); }`;

const STAR_FS = `
precision highp float;
varying vec2 vQ; uniform float uPulse, uLit;
void main() {
  vec2 p = vQ;
  float r = length(p);
  float ang = atan(p.y, p.x);
  float win = smoothstep(1.0, 0.62, max(abs(p.x), abs(p.y)));
  float s = max(0.0, cos(5.0 * (ang - 1.5707963)));
  float star = pow(s, 20.0) * exp(-r * r * 2.6) * 2.3;
  float core = exp(-r * r * 36.0) * 2.8 + exp(-r * r * 7.5) * 0.36;
  float rh = exp(-abs(p.y) * 36.0) * exp(-abs(p.x) * 3.6) * 1.2;
  float rv = exp(-abs(p.x) * 40.0) * exp(-abs(p.y) * 2.8) * 1.5;
  float halo = exp(-r * r * 3.4) * 0.24;
  float I = (star + core + rh + rv + halo) * (0.82 + uLit * 0.5) * (1.0 + uPulse * 1.1) * win;
  vec3 col = mix(vec3(1.0, 0.80, 0.52), vec3(1.0, 0.97, 0.88), clamp(core * 0.5 + star * 0.1, 0.0, 1.0));
  gl_FragColor = vec4(col * I, 1.0);
}`;

const BURST_VS = `
precision highp float;
attribute vec3 aPos; attribute vec4 aCol; attribute float aSize;
uniform mat4 uVP; uniform float uPx;
varying vec4 vCol; varying float vKind;
void main() {
  vec4 clip = uVP * vec4(aPos, 1.0);
  gl_Position = clip;
  gl_PointSize = clamp(aSize * uPx / max(clip.w, 0.001), 1.0, 14.0);
  vCol = aCol; vKind = 0.0;
}`;

function compileShader(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s);
    console.error('[极光星愿] shader compile failed:', log, '\n' + src.split('\n').slice(0, 6).join('\n'));
    return null;
  }
  return s;
}
function buildProgram(name, vsSrc, fsSrc, attrs, unis) {
  const vs = compileShader(gl.VERTEX_SHADER, vsSrc), fs = compileShader(gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) return null;
  const p = gl.createProgram();
  gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    console.error('[极光星愿] program link failed:', name, gl.getProgramInfoLog(p));
    return null;
  }
  const o = { p, a: {}, u: {} };
  for (const a of attrs) o.a[a] = gl.getAttribLocation(p, a);
  for (const u of unis) o.u[u] = gl.getUniformLocation(p, u);
  return o;
}
function makeBuffer(data, usage) {
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, data, usage || gl.STATIC_DRAW);
  return b;
}
function attrib(loc, buf, size, stride, offset) {
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset);
}
function disableAttribs() {
  const n = gl.getParameter(gl.MAX_VERTEX_ATTRIBS) || 8;
  for (let i = 0; i < n; i++) gl.disableVertexAttribArray(i);
}

/** returns 'webgl' | 'software' | 'none' — software rasterisers get the 2D poster. */
function initGL() {
  const cv = $('#scene');
  const opts = { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' };
  let ctx = null;
  try { ctx = cv.getContext('webgl', opts) || cv.getContext('experimental-webgl', opts); } catch (e) { ctx = null; }
  if (!ctx) { state.engine = '2d'; return 'none'; }
  gl = ctx;
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    glInfo.renderer = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    glInfo.vendor = ext ? String(gl.getParameter(ext.UNMASKED_VENDOR_WEBGL)) : String(gl.getParameter(gl.VENDOR));
  } catch (e) { glInfo.renderer = 'unknown'; }
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(glInfo.renderer)) {
    state.engine = '2d'; gl = null; return 'software';
  }
  programs.sky = buildProgram('sky', SKY_VS, SKY_FS, ['aPos'], ['uTime', 'uAspect', 'uHorizon', 'uBase', 'uMoon', 'uMoonVis', 'uAurora']);
  programs.tree = buildProgram('tree', TREE_VS, POINT_FS, ['aPos', 'aStar', 'aHeart', 'aCol', 'aInfo'],
    ['uVP', 'uTime', 'uPx', 'uShape', 'uMirror', 'uLight', 'uWavePos', 'uWaveStrength', 'uMaxPoint']);
  programs.ring = buildProgram('ring', RING_VS, POINT_FS, ['aOrbit', 'aMeta', 'aCol', 'aYaw'], ['uVP', 'uTime', 'uPx', 'uLight', 'uHide']);
  programs.ambient = buildProgram('ambient', AMBIENT_VS, POINT_FS, ['aPos', 'aCol', 'aMeta'], ['uVP', 'uTime', 'uPx', 'uLight', 'uKindPass', 'uHide']);
  programs.snow = buildProgram('snow', SNOW_VS, POINT_FS, ['aPos', 'aCol', 'aMeta'], ['uVP', 'uTime', 'uPx']);
  programs.star = buildProgram('star', STAR_VS, STAR_FS, ['aCorner'], ['uCenter', 'uHalf', 'uPulse', 'uLit']);
  programs.burst = buildProgram('burst', BURST_VS, POINT_FS, ['aPos', 'aCol', 'aSize'], ['uVP', 'uPx']);
  if (Object.values(programs).some(p => !p)) { state.engine = '2d'; gl = null; return 'none'; }

  quadSky = makeBuffer(new Float32Array([-1, -1, 3, -1, -1, 3]));
  quadStar = makeBuffer(new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]));
  const T = GEO.tree;
  buffers.tree = {
    pos: makeBuffer(T.pos), star: makeBuffer(T.starPos), heart: makeBuffer(T.heartPos),
    col: makeBuffer(T.col), info: makeBuffer(T.info)
  };
  const R = GEO.ring; buffers.ring = { orbit: makeBuffer(R.orbit), meta: makeBuffer(R.meta), col: makeBuffer(R.col), yaw: makeBuffer(R.yaw) };
  const A = GEO.ambient; buffers.ambient = { pos: makeBuffer(A.pos), col: makeBuffer(A.col), meta: makeBuffer(A.meta) };
  const S = GEO.snow; buffers.snow = { pos: makeBuffer(S.pos), col: makeBuffer(S.col), meta: makeBuffer(S.meta) };
  burstData = new Float32Array(CFG.BURST * 8);
  buffers.burst = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffers.burst);
  gl.bufferData(gl.ARRAY_BUFFER, burstData, gl.DYNAMIC_DRAW);
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.STENCIL_TEST);
  gl.clearColor(0.006, 0.018, 0.042, 1.0);
  state.engine = 'webgl';
  return 'webgl';
}

function drawSky() {
  const p = programs.sky;
  gl.useProgram(p.p);
  gl.uniform1f(p.u.uTime, state.time);
  gl.uniform1f(p.u.uAspect, view.aspect);
  gl.uniform1f(p.u.uHorizon, view.horizon);
  gl.uniform2f(p.u.uBase, view.baseUv[0], view.baseUv[1]);
  gl.uniform2f(p.u.uMoon, view.moonUv[0], view.moonUv[1]);
  gl.uniform1f(p.u.uMoonVis, view.moonVis);
  gl.uniform1f(p.u.uAurora, state.quality >= 1 ? 1.0 : 0.42);
  attrib(p.a.aPos, quadSky, 2, 0, 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

function drawTreePass(mirror) {
  const p = programs.tree, u = p.u, T = GEO.tree, B = buffers.tree;
  gl.useProgram(p.p);
  gl.uniformMatrix4fv(u.uVP, false, M.vp);
  gl.uniform1f(u.uTime, state.time);
  gl.uniform1f(u.uPx, view.px);
  gl.uniform1f(u.uShape, state.shape);
  gl.uniform1f(u.uMirror, mirror ? 1 : 0);
  gl.uniform1f(u.uLight, state.light);
  gl.uniform1f(u.uWavePos, state.wavePos || 0);
  gl.uniform1f(u.uWaveStrength, state.waveStrength);
  gl.uniform1f(u.uMaxPoint, 24);
  attrib(p.a.aPos, B.pos, 3, 0, 0);
  attrib(p.a.aStar, B.star, 3, 0, 0);
  attrib(p.a.aHeart, B.heart, 3, 0, 0);
  attrib(p.a.aCol, B.col, 4, 0, 0);
  attrib(p.a.aInfo, B.info, 4, 0, 0);
  gl.drawArrays(gl.POINTS, 0, T.n);
}

function drawRings() {
  const p = programs.ring, u = p.u, B = buffers.ring;
  gl.useProgram(p.p);
  gl.uniformMatrix4fv(u.uVP, false, M.vp);
  gl.uniform1f(u.uTime, state.time);
  gl.uniform1f(u.uPx, view.px);
  gl.uniform1f(u.uLight, state.light);
  gl.uniform1f(u.uHide, smoothstep(0.02, 0.22, state.shape));
  attrib(p.a.aOrbit, B.orbit, 4, 0, 0);
  attrib(p.a.aMeta, B.meta, 4, 0, 0);
  attrib(p.a.aCol, B.col, 4, 0, 0);
  attrib(p.a.aYaw, B.yaw, 1, 0, 0);
  gl.drawArrays(gl.POINTS, 0, GEO.ring.n);
}

function drawAmbient(skyOnly) {
  const p = programs.ambient, u = p.u, B = buffers.ambient;
  gl.useProgram(p.p);
  gl.uniformMatrix4fv(u.uVP, false, M.vp);
  gl.uniform1f(u.uTime, state.time);
  gl.uniform1f(u.uPx, view.px);
  gl.uniform1f(u.uLight, state.light);
  gl.uniform1f(u.uKindPass, 0);
  gl.uniform1f(u.uHide, skyOnly ? 0 : smoothstep(0.02, 0.22, state.shape));
  attrib(p.a.aPos, B.pos, 3, 0, 0);
  attrib(p.a.aCol, B.col, 4, 0, 0);
  attrib(p.a.aMeta, B.meta, 4, 0, 0);
  const start = skyOnly ? 0 : CFG.SKY, count = skyOnly ? CFG.SKY : GEO.ambient.n - CFG.SKY;
  gl.drawArrays(gl.POINTS, start, count);
}

function drawSnow() {
  if (!state.snowOn || state.quality < 1) return;
  const p = programs.snow, u = p.u, B = buffers.snow;
  gl.useProgram(p.p);
  gl.uniformMatrix4fv(u.uVP, false, M.vp);
  gl.uniform1f(u.uTime, state.time);
  gl.uniform1f(u.uPx, view.px);
  attrib(p.a.aPos, B.pos, 3, 0, 0);
  attrib(p.a.aCol, B.col, 4, 0, 0);
  attrib(p.a.aMeta, B.meta, 4, 0, 0);
  gl.drawArrays(gl.POINTS, 0, GEO.snow.n);
}

function drawBurst() {
  if (!state.burstActive) return;
  const p = programs.burst, u = p.u;
  gl.useProgram(p.p);
  gl.uniformMatrix4fv(u.uVP, false, M.vp);
  gl.uniform1f(u.uPx, view.px);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffers.burst);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, burstData);
  gl.vertexAttribPointer(p.a.aPos, 3, gl.FLOAT, false, 32, 0);
  gl.enableVertexAttribArray(p.a.aPos);
  gl.vertexAttribPointer(p.a.aCol, 4, gl.FLOAT, false, 32, 12);
  gl.enableVertexAttribArray(p.a.aCol);
  gl.vertexAttribPointer(p.a.aSize, 1, gl.FLOAT, false, 32, 28);
  gl.enableVertexAttribArray(p.a.aSize);
  gl.drawArrays(gl.POINTS, 0, state.burstActive);
}

function drawStar() {
  if (state.shapeTarget !== 0 || state.shape > 0.08) return;
  const c = project(0, CFG.STAR_Y, 0, [0, 0, 0]);
  if (!c) return;
  const nx = (c[0] / view.w) * 2 - 1, ny = 1 - (c[1] / view.h) * 2;
  const depth = Math.max(1, c[2]);
  const halfNdcY = view.f * 1.08 / depth;
  const p = programs.star, u = p.u;
  gl.useProgram(p.p);
  gl.uniform2f(u.uCenter, nx, ny);
  gl.uniform2f(u.uHalf, halfNdcY * view.h / view.w, halfNdcY);
  gl.uniform1f(u.uPulse, state.starPulse);
  gl.uniform1f(u.uLit, state.light);
  attrib(p.a.aCorner, quadStar, 2, 0, 0);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
}

function drawSceneGL() {
  if (!gl) return;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, view.cw, view.ch);
  gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
  gl.clear(gl.COLOR_BUFFER_BIT);
  disableAttribs();
  drawSky();
  gl.enable(gl.BLEND);
  gl.blendEquation(gl.FUNC_ADD);
  gl.blendFunc(gl.ONE, gl.ONE);                // premultiplied additive → zero contribution at particle edge
  const wantMirror = !state.stacked && !state.compact && state.quality >= 2 && !state.reduced &&
                     state.shape < 0.035 && state.shapeTarget === 0;
  if (wantMirror) { disableAttribs(); drawTreePass(1); }
  disableAttribs(); drawTreePass(0);
  disableAttribs(); drawRings();
  disableAttribs(); drawAmbient(true);
  disableAttribs(); drawAmbient(false);
  disableAttribs(); drawBurst();
  disableAttribs(); drawSnow();
  disableAttribs(); drawStar();
  gl.flush();
}

function resizeGL() {
  const w = Math.max(320, window.innerWidth), h = Math.max(320, window.innerHeight);
  const lay = measureLayout(w, h);
  state.width = w; state.height = h; state.stacked = lay.stacked; state.compact = lay.compact;
  document.body.classList.toggle('is-stacked', lay.stacked);
  document.body.classList.toggle('is-compact', lay.compact);
  view.w = w; view.h = h; view.aspect = w / h;
  view.tanY = Math.tan(CFG.FOV * DEG / 2); view.tanX = view.tanY * view.aspect; view.f = 1 / view.tanY;
  let qcap = state.quality >= 2 ? 1.5 : state.quality === 1 ? 1.1 : 0.86;
  let dpr = Math.min(window.devicePixelRatio || 1, qcap, COARSE ? 1.5 : 1.6);
  const pixCap = state.maxPixels * (state.quality >= 2 ? 1 : state.quality === 1 ? 0.74 : 0.52);
  dpr = Math.min(dpr, Math.sqrt(pixCap / (w * h)));
  dpr = Math.max(0.6, dpr);
  // The lightweight 2D fallback is rasterised on the CPU — keep its canvas modest.
  if (state.engine === '2d') dpr = Math.min(dpr, w * h < 700000 ? 1.1 : 0.85);
  state.dpr = dpr; view.dpr = dpr; view.cw = Math.max(1, Math.round(w * dpr)); view.ch = Math.max(1, Math.round(h * dpr));
  const cv = $('#scene');
  cv.width = view.cw; cv.height = view.ch; cv.style.width = w + 'px'; cv.style.height = h + 'px';
  view.px = view.ch / (2 * view.tanY);
  computeFit();
  updateCamera(0);
  if (gl) { gl.viewport(0, 0, view.cw, view.ch); }
  if (state.engine === '2d' && state.fallbackPoster && typeof fb2dSetup === 'function') fb2dSetup();
  if (typeof syncWishTags === 'function') syncWishTags();
  if (state.ready) renderFrame(0);
}

/* ============================================================
   04-poster.js — share poster (Canvas 2D) + 2D fallback
   ============================================================ */
const POSTER_W = 1080, POSTER_H = 1440;
let posterArtCache = null;
const posterSprites = new Map();

/* ---- sprites: hard solid core, short soft shoulder, zero at the outer edge.
   Drawn with 'lighter' on canvas → no dark ring can ever appear. ---- */
function pSprite(r, g, b) {
  r = Math.max(0, Math.min(255, Math.round(r / 32) * 32));
  g = Math.max(0, Math.min(255, Math.round(g / 32) * 32));
  b = Math.max(0, Math.min(255, Math.round(b / 32) * 32));
  const key = (r << 16) | (g << 8) | b;
  let sp = posterSprites.get(key);
  if (sp) return sp;
  sp = document.createElement('canvas');
  sp.width = sp.height = 32;
  const x = sp.getContext('2d');
  const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  const rgb = r + ',' + g + ',' + b;
  gr.addColorStop(0, 'rgba(' + rgb + ',1)');
  gr.addColorStop(0.16, 'rgba(' + rgb + ',1)');
  gr.addColorStop(0.28, 'rgba(' + rgb + ',0.62)');
  gr.addColorStop(0.48, 'rgba(' + rgb + ',0.22)');
  gr.addColorStop(0.74, 'rgba(' + rgb + ',0.05)');
  gr.addColorStop(1, 'rgba(' + rgb + ',0)');
  x.fillStyle = gr;
  x.fillRect(0, 0, 32, 32);
  posterSprites.set(key, sp);
  return sp;
}

function pGlow(c, r, g, b, x, y, size, alpha) {
  if (!(alpha > 0.004) || !(size > 0)) return;
  c.globalAlpha = Math.min(1, alpha);
  c.drawImage(pSprite(r, g, b), x - size * 0.5, y - size * 0.5, size, size);
}

function pSparkle(c, x, y, r, alpha, color) {
  c.save();
  c.globalAlpha = alpha;
  c.fillStyle = color || '#ffe9c4';
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = i * PI / 4, rad = (i % 2 === 0) ? r : r * 0.16;
    c[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  c.closePath();
  c.fill();
  c.restore();
}

function pTracked(c, text, x, y, tracking, align) {
  const chars = Array.from(text);
  const widths = chars.map(function (ch) { return c.measureText(ch).width; });
  let total = 0;
  for (let i = 0; i < widths.length; i++) total += widths[i];
  total += tracking * Math.max(0, chars.length - 1);
  let px = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  const prev = c.textAlign;
  c.textAlign = 'left';
  for (let i = 0; i < chars.length; i++) {
    c.fillText(chars[i], px, y);
    px += widths[i] + tracking;
  }
  c.textAlign = prev;
  return total;
}

/* ---- night sky: aurora curtains, stars, moon ---- */
function pDrawBackdrop(c, W, H, hideMoon) {
  const u = Math.min(W, H);
  let seed = 20261225;
  const pr = function () { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };

  const bg = c.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#02050e');
  bg.addColorStop(0.36, '#051127');
  bg.addColorStop(0.70, '#081a33');
  bg.addColorStop(1, '#020811');
  c.fillStyle = bg;
  c.fillRect(0, 0, W, H);

  c.save();
  c.globalCompositeOperation = 'lighter';
  let rg = c.createRadialGradient(W * 0.74, H * 0.20, 0, W * 0.74, H * 0.20, W * 0.60);
  rg.addColorStop(0, 'rgba(42,104,186,0.24)');
  rg.addColorStop(0.45, 'rgba(22,66,140,0.10)');
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = rg;
  c.fillRect(0, 0, W, H);

  rg = c.createRadialGradient(W * 0.18, H * 0.38, 0, W * 0.18, H * 0.38, W * 0.52);
  rg.addColorStop(0, 'rgba(67,42,130,0.12)');
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = rg;
  c.fillRect(0, 0, W, H);

  // horizon aurora haze (elliptical)
  c.save();
  c.translate(W * 0.5, H * 0.705);
  c.scale(1, 0.26);
  rg = c.createRadialGradient(0, 0, 0, 0, 0, W * 0.58);
  rg.addColorStop(0, 'rgba(30,142,166,0.24)');
  rg.addColorStop(0.55, 'rgba(18,84,120,0.09)');
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = rg;
  c.beginPath(); c.arc(0, 0, W * 0.58, 0, TAU); c.fill();
  c.restore();

  // aurora curtains — cubic curves, drawn in three soft passes
  const curtain = function (pts, colA, colB, width, strength) {
    const x1 = pts[0] * W, y1 = pts[1] * H;
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    let minX = x1, maxX = x1;
    for (let i = 0; i < pts.length; i += 2) { minX = Math.min(minX, pts[i] * W); maxX = Math.max(maxX, pts[i] * W); }
    const lg = c.createLinearGradient(minX, 0, maxX, 0);
    lg.addColorStop(0, colA.replace('A', '0'));
    lg.addColorStop(0.3, colA.replace('A', '0.7'));
    lg.addColorStop(0.62, colB);
    lg.addColorStop(1, colB.replace(/[\d.]+\)$/, '0)'));
    c.strokeStyle = lg;
    const draw = function () {
      c.beginPath();
      c.moveTo(x1, y1);
      for (let i = 2; i < pts.length; i += 6) {
        c.bezierCurveTo(pts[i] * W, pts[i + 1] * H, pts[i + 2] * W, pts[i + 3] * H, pts[i + 4] * W, pts[i + 5] * H);
      }
      c.stroke();
    };
    const passes = [[1, 0.16], [2.3, 0.06], [0.4, 0.24]];
    for (let k = 0; k < passes.length; k++) {
      c.lineWidth = width * u * passes[k][0];
      c.globalAlpha = Math.max(0, Math.min(1, strength * passes[k][1]));
      draw();
    }
    c.restore();
  };
  // A — the bright teal ribbon behind the moon & star
  curtain([0.48, -0.035, 0.58, 0.145, 0.665, 0.015, 0.755, 0.085, 0.87, 0.195, 0.955, 0.025, 1.06, 0.10],
    'rgba(74,224,206,A)', 'rgba(76,170,255,0.72)', 0.058, 0.30);
  // B — blue ribbon dropping into the tree
  curtain([0.40, 0.30, 0.50, 0.17, 0.585, 0.315, 0.69, 0.205, 0.785, 0.125, 0.865, 0.275, 0.985, 0.155],
    'rgba(72,132,255,A)', 'rgba(152,110,255,0.62)', 0.047, 0.20);
  // C — violet upper-left
  curtain([-0.04, 0.215, 0.055, 0.045, 0.125, 0.275, 0.20, 0.145, 0.265, 0.06, 0.31, 0.15, 0.36, 0.105],
    'rgba(155,101,255,A)', 'rgba(86,196,255,0.62)', 0.048, 0.13);
  // D — faint low teal at right
  curtain([0.70, 0.52, 0.80, 0.42, 0.88, 0.56, 0.95, 0.45, 0.99, 0.39, 1.02, 0.45, 1.07, 0.41],
    'rgba(38,184,170,A)', 'rgba(42,128,208,0.55)', 0.06, 0.085);

  // stars
  const nStars = Math.max(70, Math.min(520, Math.round((W * H / (u * u)) * 225)));
  for (let i = 0; i < nStars; i++) {
    const x = pr() * W, y = pr() * H * 0.84;
    const q = pr();
    let r = 188 + pr() * 50, g = 208 + pr() * 40, b = 246;
    if (q < 0.16) { r = 255; g = 218; b = 168; }
    else if (q < 0.30) { r = 130; g = 220; b = 236; }
    const sz = u * (0.0032 + Math.pow(pr(), 2.2) * 0.0085);
    pGlow(c, r, g, b, x, y, sz * 2.2, 0.22 + pr() * 0.55);
  }
  // four-point "needle" stars
  for (let i = 0; i < 16; i++) {
    const x = pr() * W, y = pr() * H * 0.7;
    pSparkle(c, x, y, u * (0.006 + pr() * 0.008), 0.35 + pr() * 0.5, pr() < 0.5 ? '#ffe4b5' : '#dfeeff');
  }

  if (hideMoon) { c.restore(); return; }
  // moon
  const mx = W * 0.78, my = H * 0.185, mr = u * 0.066;
  let mg = c.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 4.2);
  mg.addColorStop(0, 'rgba(140,180,245,0.34)');
  mg.addColorStop(0.35, 'rgba(92,132,220,0.13)');
  mg.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = mg;
  c.beginPath(); c.arc(mx, my, mr * 4.2, 0, TAU); c.fill();

  mg = c.createRadialGradient(mx - mr * 0.32, my - mr * 0.38, mr * 0.08, mx, my, mr * 1.15);
  mg.addColorStop(0, '#f5f9ff');
  mg.addColorStop(0.34, '#cfdcf5');
  mg.addColorStop(0.68, '#95addc');
  mg.addColorStop(0.93, '#637ead');
  mg.addColorStop(1, '#4a618c');
  c.fillStyle = mg;
  c.beginPath(); c.arc(mx, my, mr, 0, TAU); c.fill();
  // soft night-side shading
  mg = c.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, mr * 0.2, mx, my, mr);
  mg.addColorStop(0, 'rgba(6,16,44,0)');
  mg.addColorStop(0.72, 'rgba(6,16,44,0.06)');
  mg.addColorStop(1, 'rgba(4,12,34,0.48)');
  c.fillStyle = mg;
  c.beginPath(); c.arc(mx, my, mr, 0, TAU); c.fill();
  // a couple of very faint maria
  c.save();
  c.beginPath(); c.arc(mx, my, mr, 0, TAU); c.clip();
  c.fillStyle = 'rgba(70,96,150,0.16)';
  c.beginPath(); c.ellipse(mx + mr * 0.25, my - mr * 0.05, mr * 0.24, mr * 0.17, -0.4, 0, TAU); c.fill();
  c.beginPath(); c.ellipse(mx - mr * 0.18, my + mr * 0.30, mr * 0.20, mr * 0.13, 0.3, 0, TAU); c.fill();
  c.restore();
  // thin rim light
  c.strokeStyle = 'rgba(220,236,255,0.45)';
  c.lineWidth = Math.max(1, u * 0.0016);
  c.beginPath(); c.arc(mx, my, mr * 0.993, 0, TAU); c.stroke();
  // little sparkle beside the moon
  pSparkle(c, mx - mr * 1.9, my + mr * 1.7, u * 0.011, 0.75, '#f4efe2');
  // hair-thin constellation line
  c.strokeStyle = 'rgba(160,206,255,0.17)';
  c.lineWidth = Math.max(1, u * 0.0011);
  c.beginPath();
  c.moveTo(mx + mr * 1.5, my + mr * 0.55);
  c.lineTo(mx + mr * 2.5, my + mr * 0.95);
  c.lineTo(mx + mr * 3.4, my + mr * 0.2);
  c.lineTo(mx + mr * 4.4, my + mr * 0.8);
  c.stroke();
  pGlow(c, 220, 236, 255, mx + mr * 1.5, my + mr * 0.55, u * 0.02, 0.7);
  pGlow(c, 220, 236, 255, mx + mr * 2.5, my + mr * 0.95, u * 0.02, 0.6);
  pGlow(c, 220, 236, 255, mx + mr * 3.4, my + mr * 0.2, u * 0.02, 0.55);
  pGlow(c, 220, 236, 255, mx + mr * 4.4, my + mr * 0.8, u * 0.02, 0.55);
  c.restore();
}

function pGroundGlow(c, cx, by, SS) {
  c.save();
  c.translate(cx, by + 0.04 * SS);
  c.scale(1, 0.24);
  let rg = c.createRadialGradient(0, 0, 0, 0, 0, 5.1 * SS);
  rg.addColorStop(0, 'rgba(64,168,188,0.26)');
  rg.addColorStop(0.42, 'rgba(28,90,126,0.12)');
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = rg;
  c.beginPath(); c.arc(0, 0, 5.1 * SS, 0, TAU); c.fill();
  c.restore();
}

function pProject(cx, by, SS, yaw, x, y, z, out) {
  const ca = Math.cos(yaw), sa = Math.sin(yaw);
  const rx = ca * x + sa * z, rz = -sa * x + ca * z;
  const p = 1 / (1 + rz * 0.02);
  out[0] = cx + rx * SS * p;
  out[1] = by - y * SS * p;
  out[2] = rz;
  out[3] = p;
  return out;
}
const _pOut = [0, 0, 0, 0];

function pDrawTree(c, cx, by, SS, yaw, strength) {
  const T = GEO.tree, S = strength || 1;
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < T.n; i++) {
    pProject(cx, by, SS, yaw, T.pos[i * 3], T.pos[i * 3 + 1], T.pos[i * 3 + 2], _pOut);
    const px = _pOut[0], py = _pOut[1];
    if (px < -48 || px > c.canvas.width + 48 || py < -48 || py > c.canvas.height + 48) continue;
    const r = T.col[i * 4] * 255, g = T.col[i * 4 + 1] * 255, b = T.col[i * 4 + 2] * 255;
    const alpha = T.col[i * 4 + 3] * S, kind = T.info[i * 4 + 3];
    const sz = T.info[i * 4] * SS * _pOut[3];
    if (kind === 2) {
      pGlow(c, r, g, b, px, py, sz * 3.3, alpha * 0.22);
      pGlow(c, r, g, b, px, py, sz * 1.45, Math.min(1, alpha * 0.82));
      pGlow(c, 255, 247, 230, px, py, sz * 0.62, 0.56);
    } else if (kind === 1) {
      pGlow(c, r, g, b, px, py, sz * 2.15, Math.min(1, alpha * 0.62));
    } else {
      pGlow(c, r, g, b, px, py, Math.max(2.0, sz * 1.9), Math.min(0.84, alpha * 0.70));
    }
  }
  c.restore();
}

function pDrawStar(c, cx, by, SS, yaw) {
  pProject(cx, by, SS, yaw, 0, CFG.STAR_Y, 0, _pOut);
  const x = _pOut[0], y = _pOut[1], sp = SS * _pOut[3];
  c.save();
  c.globalCompositeOperation = 'lighter';
  pGlow(c, 255, 222, 162, x, y, sp * 2.1, 0.20);
  pGlow(c, 255, 236, 198, x, y, sp * 0.62, 0.72);
  pSparkle(c, x, y, sp * 1.25, 0.95, '#ffe3ab');
  pSparkle(c, x, y, sp * 0.52, 1.0, '#fff4da');
  c.restore();
}

function pDrawRings(c, cx, by, SS, yaw, layer) {
  const R = GEO.ring;
  const ca = Math.cos(yaw), sa = Math.sin(yaw);
  const yw = 0.55, cyw = Math.cos(yw), syw = Math.sin(yw);
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < R.n; i++) {
    const st = R.orbit[i * 4 + 2], ct = R.orbit[i * 4 + 3];
    const ang = R.meta[i * 4] + 0.9;
    const rr = R.orbit[i * 4];
    const lx = rr * (Math.cos(ang) * cyw + Math.sin(ang) * (-st * syw));
    const ly = R.orbit[i * 4 + 1] + rr * Math.sin(ang) * ct;
    const lz = rr * (Math.cos(ang) * (-syw) + Math.sin(ang) * (st * cyw));
    const rx = ca * lx + sa * lz, rz = -sa * lx + ca * lz;
    const front = rz > 0;
    if ((layer === 'front') !== front) continue;
    const p = 1 / (1 + rz * 0.02);
    const X = cx + rx * SS * p, Y = by - ly * SS * p;
    const r = R.col[i * 4] * 255, g = R.col[i * 4 + 1] * 255, b = R.col[i * 4 + 2] * 255;
    const sz = R.meta[i * 4 + 2] * SS * p;
    const al = R.col[i * 4 + 3] * (layer === 'front' ? 0.95 : 0.66);
    pGlow(c, r, g, b, X, Y, Math.max(2, sz * 2.05), Math.min(0.95, al));
    if (R.meta[i * 4 + 2] > 0.085) pGlow(c, r, g, b, X, Y, sz * 3.4, 0.24);
  }
  c.restore();
}

function pDrawAmbient(c, cx, by, SS, yaw) {
  const A = GEO.ambient;
  c.save();
  c.globalCompositeOperation = 'lighter';
  // lake glints (far scatter on the ground plane)
  for (let i = CFG.SKY; i < CFG.SKY + CFG.LAKE; i++) {
    pProject(cx, by, SS, yaw, A.pos[i * 3], A.pos[i * 3 + 1], A.pos[i * 3 + 2], _pOut);
    const X = _pOut[0], Y = _pOut[1];
    if (X < -20 || X > c.canvas.width + 20 || Y < -20 || Y > c.canvas.height + 20) continue;
    const sz = A.meta[i * 4] * SS * 2.7 * _pOut[3];
    pGlow(c, A.col[i * 4] * 255, A.col[i * 4 + 1] * 255, A.col[i * 4 + 2] * 255, X, Y, Math.max(2, sz), A.col[i * 4 + 3] * 0.6);
  }
  // four wrapped gifts made of tiny lights
  for (let i = CFG.SKY + CFG.LAKE; i < A.n; i++) {
    pProject(cx, by, SS, yaw, A.pos[i * 3], A.pos[i * 3 + 1], A.pos[i * 3 + 2], _pOut);
    const X = _pOut[0], Y = _pOut[1];
    const sz = A.meta[i * 4] * SS * 2.1 * _pOut[3];
    pGlow(c, A.col[i * 4] * 255, A.col[i * 4 + 1] * 255, A.col[i * 4 + 2] * 255, X, Y, Math.max(2.2, sz), Math.min(0.92, A.col[i * 4 + 3] * 0.86));
  }
  c.restore();
}

function pDrawSnow(c, W, H) {
  const u = Math.min(W, H);
  let seed = 77031;
  const pr = function () { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const n = Math.max(26, Math.min(140, Math.round((W * H / (u * u)) * 70)));
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const x = pr() * W, y = (0.06 + pr() * 0.78) * H;
    const s = u * (0.0038 + Math.pow(pr(), 2.0) * 0.010);
    pGlow(c, 226, 238, 255, x, y, s * 2.6, 0.18 + pr() * 0.36);
    if (i % 9 === 0) pSparkle(c, x, y, s * 1.15, 0.36 + pr() * 0.25, '#eef5ff');
  }
  c.restore();
}

/* ---- build the static art layer once; share posters only add text ---- */
function buildPosterArt() {
  if (posterArtCache) return posterArtCache;
  const cv = document.createElement('canvas');
  cv.width = POSTER_W; cv.height = POSTER_H;
  const c = cv.getContext('2d');
  pDrawBackdrop(c, POSTER_W, POSTER_H);
  const cx = 540, by = 1008, SS = 77, yaw = 0.40;
  pGroundGlow(c, cx, by, SS);
  pDrawRings(c, cx, by, SS, yaw, 'back');
  pDrawTree(c, cx, by, SS, yaw, 0.80);
  pDrawRings(c, cx, by, SS, yaw, 'front');
  pDrawAmbient(c, cx, by, SS, yaw);
  pDrawSnow(c, POSTER_W, POSTER_H);
  pDrawStar(c, cx, by, SS, yaw);
  posterArtCache = cv;
  return cv;
}

/* ---- text layout ---- */
function pWrap(c, text, maxW) {
  const lines = [];
  const chars = Array.from(String(text || '').replace(/\s+/g, ' ').trim());
  let cur = '';
  const noStart = '，。！？；：、）》」』”’…,.!?;:';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (cur && c.measureText(cur + ch).width > maxW) {
      if (noStart.indexOf(ch) >= 0) { cur += ch; lines.push(cur); cur = ''; continue; }
      // don't split a latin word if avoidable
      const m = cur.match(/[A-Za-z0-9]+$/);
      if (m && ch.match(/[A-Za-z0-9]/) && cur.length > m[0].length + 2) {
        lines.push(cur.slice(0, cur.length - m[0].length));
        cur = m[0] + ch;
      } else {
        lines.push(cur);
        cur = ch;
      }
    } else cur += ch;
  }
  if (cur) lines.push(cur);
  return lines;
}

function pPickLayout(c, text) {
  const sizes = [50, 46, 42, 38, 35, 32, 29, 26];
  for (let k = 0; k < sizes.length; k++) {
    const fs = sizes[k];
    c.font = '600 ' + fs + 'px "Noto Serif SC", "Songti SC", "STSong", serif';
    const lines = pWrap(c, text, POSTER_W - 270);
    if (lines.length <= 3) return { fs: fs, lines: lines, lh: Math.round(fs * 1.48) };
  }
  c.font = '600 26px "Noto Serif SC", "Songti SC", serif';
  const lines = pWrap(c, text, POSTER_W - 270);
  while (lines.length > 3) {
    // pathological long input: clamp the third line with an ellipsis
    lines[2] = lines[2].replace(/.$/, '…');
    lines.length = 3;
  }
  return { fs: 26, lines: lines, lh: 38 };
}

function drawPosterText(c, name, text) {
  const W = POSTER_W, H = POSTER_H;
  c.save();
  c.textBaseline = 'middle';
  c.textAlign = 'left';

  // soft night veil behind the written wish, so the words always stay clear
  const veil = c.createLinearGradient(0, 936, 0, 1084);
  veil.addColorStop(0, 'rgba(2,7,17,0)');
  veil.addColorStop(0.45, 'rgba(2,7,17,0.62)');
  veil.addColorStop(1, 'rgba(2,7,17,0.94)');
  c.fillStyle = veil;
  c.fillRect(0, 936, W, H - 936);

  // brand — upper left
  pSparkle(c, 83, 84, 19, 1, '#eac487');
  c.font = '700 40px "Noto Serif SC", "Songti SC", serif';
  c.fillStyle = '#f5f0e5';
  c.fillText('极光星愿', 121, 87);
  const bw = c.measureText('极光星愿').width;
  c.fillStyle = 'rgba(214,190,150,0.42)';
  c.fillRect(121 + bw + 22, 66, 1, 38);
  c.font = '600 24px "Cormorant Garamond", Georgia, serif';
  c.fillStyle = 'rgba(226,199,158,0.9)';
  pTracked(c, 'NOËL', 121 + bw + 43, 88, 4, 'left');

  // date — upper right
  c.font = '500 19px "Cormorant Garamond", Georgia, serif';
  c.fillStyle = 'rgba(232,202,160,0.72)';
  pTracked(c, 'CHRISTMAS · 2026', W - 72, 86, 3.6, 'right');

  // eyebrow
  const eyeY = 1076;
  c.font = '500 19px "Cormorant Garamond", Georgia, serif';
  c.fillStyle = 'rgba(232,202,160,0.88)';
  const eyW = pTracked(c, 'A WISH UNDER THE AURORA', W / 2, eyeY, 5, 'center');
  c.strokeStyle = 'rgba(226,191,138,0.36)';
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(W / 2 - eyW / 2 - 88, eyeY); c.lineTo(W / 2 - eyW / 2 - 24, eyeY);
  c.moveTo(W / 2 + eyW / 2 + 24, eyeY); c.lineTo(W / 2 + eyW / 2 + 88, eyeY);
  c.stroke();

  // wish text
  const L = pPickLayout(c, text);
  c.font = '600 ' + L.fs + 'px "Noto Serif SC", "Songti SC", "STSong", serif';
  c.textAlign = 'center';
  c.fillStyle = '#f8f3e9';
  const startY = 1120;
  let y = startY;
  for (let i = 0; i < L.lines.length; i++) { c.fillText(L.lines[i], W / 2, y); y += L.lh; }
  const lastY = y - L.lh;

  // decorative quotation marks
  c.textAlign = 'left';
  c.font = 'italic 500 104px "Cormorant Garamond", Georgia, serif';
  c.fillStyle = 'rgba(230,190,135,0.50)';
  c.fillText('“', 46, startY - 4);
  c.textAlign = 'right';
  c.fillText('”', W - 46, lastY + 2);

  // author
  const authorY = lastY + 48;
  c.textAlign = 'center';
  c.font = '500 26px "Noto Serif SC", "Songti SC", serif';
  c.fillStyle = '#e5c190';
  c.fillText('— ' + (name || '一位许愿的人') + ' —', W / 2, authorY);

  // divider: thin lines + four-point star
  const dY = authorY + 31;
  c.strokeStyle = 'rgba(226,191,138,0.34)';
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(W / 2 - 72, dY); c.lineTo(W / 2 - 18, dY);
  c.moveTo(W / 2 + 18, dY); c.lineTo(W / 2 + 72, dY);
  c.stroke();
  pSparkle(c, W / 2, dY, 7, 0.9, '#e8c28e');

  // blessing
  const mY = dY + 35;
  c.font = '400 32px "Noto Serif SC", "Songti SC", serif';
  c.fillStyle = 'rgba(243,222,183,0.92)';
  c.textAlign = 'center';
  pTracked(c, '圣诞快乐 · 岁岁平安', W / 2, mY, 4, 'center');

  // footer — a whisper, not a billboard
  c.textAlign = 'left';
  c.font = '500 15px "Cormorant Garamond", Georgia, serif';
  c.fillStyle = 'rgba(188,206,232,0.48)';
  pTracked(c, 'A LITTLE STARLIGHT FOR YOU', 72, H - 40, 3, 'left');
  c.textAlign = 'right';
  c.font = 'italic 500 25px "Cormorant Garamond", Georgia, serif';
  c.fillStyle = 'rgba(230,200,160,0.62)';
  c.fillText('jusit', W - 72, H - 41);
  c.restore();
}

/** wish: { id, name, text } → <canvas> 1080×1440 */
function makeSharePoster(wish) {
  const art = buildPosterArt();
  const cv = document.createElement('canvas');
  cv.width = POSTER_W; cv.height = POSTER_H;
  const c = cv.getContext('2d');
  c.drawImage(art, 0, 0);
  drawPosterText(c, (wish && wish.name) || '', (wish && wish.text) || '愿这一夜星光，落进你的心里。');
  return cv;
}

/* ---- 2D fallback: same scene, drawn once per resize, no animation ---- */
function paintFallbackPoster() {
  let cv = $('#scene');
  let c = null;
  try { c = cv.getContext('2d'); } catch (e) { c = null; }
  if (!c) {
    // the old canvas may be locked to a (software) WebGL context — swap in a fresh one
    const nc = document.createElement('canvas');
    nc.id = 'scene';
    nc.className = cv.className;
    nc.setAttribute('aria-hidden', 'true');
    cv.replaceWith(nc);
    cv = nc;
    c = cv.getContext('2d');
  }
  if (!c) return;
  const cw = Math.max(1, Math.round(view.cw)), ch = Math.max(1, Math.round(view.ch));
  if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
  cv.style.width = view.w + 'px';
  cv.style.height = view.h + 'px';

  const stacked = state.stacked, compact = state.compact;
  pDrawBackdrop(c, cw, ch, stacked);
  const SS = stacked ? ch * 0.049 : compact ? Math.min(ch * 0.070, cw * 0.050) : Math.min(ch * 0.58 / 9.7, cw * 0.27 / 4.6);
  const cx = compact ? cw * 0.70 : stacked ? cw * 0.5 : cw * 0.67;
  const by = compact ? ch * 0.84 : stacked ? ch * 0.93 : ch * 0.84;
  const yaw = 0.40;
  pGroundGlow(c, cx, by, SS);
  pDrawRings(c, cx, by, SS, yaw, 'back');
  pDrawTree(c, cx, by, SS, yaw, 0.92);
  pDrawRings(c, cx, by, SS, yaw, 'front');
  pDrawAmbient(c, cx, by, SS, yaw);
  pDrawSnow(c, cw, ch);
  pDrawStar(c, cx, by, SS, yaw);
}

/* ============================================================
   Lightweight animated 2D fallback (software WebGL / no WebGL).
   The rich tree, rings, glints, lake and backdrop are rasterised ONCE
   into cached layers. Each frame then only:
     - blits the cached scene once (with a gentle breathing sway)
     - adds ~150 additive sparkles: twinkling baubles, orbiting ring
       comets, sky stars, a pulsing topper and drifting snow
   That keeps the CPU cost tiny while the night still feels alive.
   ============================================================ */
let fb2d = {
  c: null, cv: null, base: null, cw: 0, ch: 0, cx: 0, by: 0, SS: 0,
  twinkles: null, comets: null, skyIdx: null, flakes: null,
  running: false, last: 0, acc: 0, fpsN: 0, fpsT: 0
};
const FB_YAW = 0.42;

function fb2dContext() {
  let cv = $('#scene'), c = null;
  try { c = cv.getContext('2d', { alpha: false }); } catch (e) { c = null; }
  if (c) return { cv: cv, c: c };
  // A WebGL context already owns this canvas — replace it with a fresh one.
  const nc = document.createElement('canvas');
  nc.id = 'scene'; nc.className = cv.className;
  nc.setAttribute('aria-hidden', 'true');
  cv.replaceWith(nc);
  try { c = nc.getContext('2d', { alpha: false }); } catch (e) { c = null; }
  return c ? { cv: nc, c: c } : null;
}

/** Rasterise the full tree scene once (all baubles, half the garland,
    a third of the needles, halves of the trunk) on a transparent layer. */
function fb2dBuildScene(cw, ch, cx, by, SS, yaw) {
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  const c = cv.getContext('2d');
  if (!c) return cv;
  pDrawRings(c, cx, by, SS, yaw, 'back');
  c.save();
  c.globalCompositeOperation = 'lighter';
  const T = GEO.tree, S = 0.88;
  for (let i = 0; i < T.n; i++) {
    const kind = T.info[i * 4 + 3];
    if (kind !== 2 && i % 3 !== 0) continue;       // needles: every third
    const px0 = T.pos[i * 3], py0 = T.pos[i * 3 + 1], pz0 = T.pos[i * 3 + 2];
    pProject(cx, by, SS, yaw, px0, py0, pz0, _pOut);
    const px = _pOut[0], py = _pOut[1];
    if (px < -48 || px > cw + 48 || py < -48 || py > ch + 48) continue;
    const r = T.col[i * 4] * 255, g = T.col[i * 4 + 1] * 255, b = T.col[i * 4 + 2] * 255;
    const alpha = T.col[i * 4 + 3] * S;
    const sz = T.info[i * 4] * SS * _pOut[3];
    if (kind === 2) {
      pGlow(c, r, g, b, px, py, sz * 3.3, alpha * 0.22);
      pGlow(c, r, g, b, px, py, sz * 1.45, Math.min(1, alpha * 0.82));
      pGlow(c, 255, 247, 230, px, py, sz * 0.62, 0.56);
    } else if (kind === 1) {
      pGlow(c, r, g, b, px, py, sz * 2.15, Math.min(1, alpha * 0.62));
    } else {
      pGlow(c, r, g, b, px, py, Math.max(2.0, sz * 1.9), Math.min(0.84, alpha * 0.70));
    }
  }
  c.restore();
  pDrawRings(c, cx, by, SS, yaw, 'front');
  pDrawAmbient(c, cx, by, SS, yaw);
  return cv;
}

/** Build cached layers & draw-lists for the current viewport. */
function fb2dSetup() {
  if (state.engine !== '2d' || !state.fallbackPoster) return;
  if (state.reduced) { fb2d.running = false; paintFallbackPoster(); return; }
  const cc = fb2dContext();
  if (!cc) return;
  const c = cc.c, cv = cc.cv;
  const cw = Math.max(1, Math.round(view.cw)), ch = Math.max(1, Math.round(view.ch));
  if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
  cv.style.width = view.w + 'px'; cv.style.height = view.h + 'px';
  fb2d.cv = cv; fb2d.c = c; fb2d.cw = cw; fb2d.ch = ch;
  fb2d.stacked = state.stacked; fb2d.compact = state.compact;
  fb2d.SS = state.stacked ? ch * 0.049 : state.compact ? Math.min(ch * 0.070, cw * 0.050) : Math.min(ch * 0.58 / 9.7, cw * 0.27 / 4.6);
  fb2d.cx = state.compact ? cw * 0.70 : state.stacked ? cw * 0.5 : cw * 0.67;
  fb2d.by = state.compact ? ch * 0.84 : state.stacked ? ch * 0.93 : ch * 0.84;
  const cx = fb2d.cx, by = fb2d.by, SS = fb2d.SS;

  // 1) static backdrop + ground glow (never swayed)
  const bg = document.createElement('canvas'); bg.width = cw; bg.height = ch;
  const bc = bg.getContext('2d');
  pDrawBackdrop(bc, cw, ch, state.stacked);
  pGroundGlow(bc, cx, by, SS);
  // 2) one rich transparent layer: rings behind → tree → rings in front → glints & gifts
  const scene = fb2dBuildScene(cw, ch, cx, by, SS, FB_YAW);
  // Bake backdrop + scene into ONE opaque image: the animation loop then costs a
  // single blit per frame (plus a few dozen additive sparkles), not a full-scene redraw.
  const base = document.createElement('canvas'); base.width = cw; base.height = ch;
  const bc2 = base.getContext('2d');
  bc2.drawImage(bg, 0, 0);
  bc2.globalCompositeOperation = 'lighter';
  bc2.drawImage(scene, 0, 0);
  fb2d.base = base;

  // 3) small pools of live sparkles
  const T = GEO.tree, tw = [];
  for (let i = 0; i < T.n; i++) {
    const kind = T.info[i * 4 + 3];
    if ((kind === 2 && i % 5 === 0) || (kind === 1 && i % 130 === 0)) {
      tw.push({ i: i, kind: kind, ph: T.info[i * 4 + 1], sp: 1.3 + (i % 11) * 0.11,
        r: T.col[i * 4] * 255, g: T.col[i * 4 + 1] * 255, b: T.col[i * 4 + 2] * 255 });
    }
  }
  fb2d.twinkles = tw;
  const comets = [];
  for (let i = 0; i < GEO.ring.n; i += 80) comets.push(i);
  fb2d.comets = comets;
  const sky = [], skyStep = Math.max(1, Math.round(CFG.SKY / 18));
  for (let i = 0; i < CFG.SKY; i += skyStep) sky.push(i);
  fb2d.skyIdx = sky;

  const flakes = [];
  let seed = 99173;
  const pr = function () { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const nf = Math.round(clamp(cw * ch / 18000, 26, 78));
  const fscale = Math.min(cw, ch) / 900 + 0.55;
  for (let i = 0; i < nf; i++) {
    flakes.push({ x: pr() * cw, y: pr() * ch, r: (0.9 + Math.pow(pr(), 2.2) * 2.4) * fscale,
      v: 13 + pr() * 28, a: 0.15 + pr() * 0.28, ph: pr() * TAU, sw: 6 + pr() * 16, star: i % 9 === 0 });
  }
  fb2d.flakes = flakes;
  fb2d.last = 0; fb2d.acc = 0; fb2d.fpsN = 0; fb2d.fpsT = 0;
  if (!fb2d.running) { fb2d.running = true; requestAnimationFrame(fb2dFrame); }
  fb2dDraw(state.time, 0);
}

function fb2dFrame(now) {
  if (!fb2d.running) return;
  if (state.engine !== '2d' || !state.fallbackPoster) { fb2d.running = false; return; }
  if (state.reduced) { fb2d.running = false; paintFallbackPoster(); return; }
  requestAnimationFrame(fb2dFrame);
  if (!state.ready) { fb2d.last = now; return; }
  if (!fb2d.last) fb2d.last = now;
  const raw = (now - fb2d.last) / 1000; fb2d.last = now;
  let dt = raw; if (dt > 0.1) dt = 0.1; if (dt < 0) dt = 0;
  fb2d.fpsT += raw; fb2d.fpsN++;
  if (fb2d.fpsT >= 0.8) { state.fps = fb2d.fpsN / fb2d.fpsT; fb2d.fpsT = 0; fb2d.fpsN = 0; }
  if (!state.overlay) state.time += dt;
  const lt = state.lightTarget || 0.3;
  state.light += (lt - state.light) * (1 - Math.exp(-dt * 2.3));
  if (Math.abs(lt - state.light) < 0.002) state.light = lt;
  state.starPulse *= Math.exp(-dt * 1.7);
  if (state.starPulse < 0.002) state.starPulse = 0;
  fb2d.acc += dt;
  if (fb2d.acc < 1 / 30) return;               // never ask the CPU for more than ~30 fps
  fb2d.acc = fb2d.acc > 0.1 ? 0 : fb2d.acc;
  if (state.overlay) return;                    // pause drawing behind open modals
  const drawStart = performance.now();
  fb2dDraw(state.time, dt);
  state.fb2dMs = (state.fb2dMs || 0) * 0.8 + (performance.now() - drawStart) * 0.2;
  state.frames++;
}

function fb2dDraw(t, dt) {
  const c = fb2d.c, cw = fb2d.cw, ch = fb2d.ch, cx = fb2d.cx, by = fb2d.by, SS = fb2d.SS;
  if (!c || !fb2d.base) return;
  const out = _pOut;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  c.drawImage(fb2d.base, 0, 0);
  c.globalCompositeOperation = 'lighter';

  // twinkling baubles & garland highlights
  const T = GEO.tree;
  for (let k = 0; k < fb2d.twinkles.length; k++) {
    const w = fb2d.twinkles[k], i = w.i;
    pProject(cx, by, SS, FB_YAW, T.pos[i * 3], T.pos[i * 3 + 1], T.pos[i * 3 + 2], out);
    const tw = 0.5 + 0.5 * Math.sin(t * w.sp + w.ph);
    const sz = T.info[i * 4] * SS * out[3];
    if (w.kind === 2) {
      pGlow(c, w.r, w.g, w.b, out[0], out[1], sz * 3.5, 0.08 + 0.30 * tw);
      pSparkle(c, out[0], out[1], Math.max(4, sz * (0.5 + 0.6 * tw)), 0.18 + 0.55 * tw, '#fff3dc');
    } else {
      pGlow(c, 255, 228, 180, out[0], out[1], Math.max(4, sz * 3.0), 0.10 + 0.42 * tw);
    }
  }

  // a few bright beads circulating along the three tilted rings
  const R = GEO.ring, cyw = Math.cos(0.55), syw = Math.sin(0.55), ca = Math.cos(FB_YAW), sa = Math.sin(FB_YAW);
  for (let k = 0; k < fb2d.comets.length; k++) {
    const i = fb2d.comets[k];
    const st = R.orbit[i * 4 + 2], ct = R.orbit[i * 4 + 3], rr = R.orbit[i * 4];
    const ang = R.meta[i * 4] + 0.9 + t * R.meta[i * 4 + 1] * 1.3;
    const cs = Math.cos(ang), sn = Math.sin(ang);
    const lx = rr * (cs * cyw + sn * (-st * syw));
    const ly = R.orbit[i * 4 + 1] + rr * sn * ct;
    const lz = rr * (cs * (-syw) + sn * (st * cyw));
    const rx = ca * lx + sa * lz, rz = -sa * lx + ca * lz;
    const p = 1 / (1 + rz * 0.02);
    const X = cx + rx * SS * p, Y = by - ly * SS * p;
    const r = R.col[i * 4] * 255, g = R.col[i * 4 + 1] * 255, b = R.col[i * 4 + 2] * 255;
    const sz = Math.max(3, R.meta[i * 4 + 2] * SS * p * 3.8);
    const al = (rz > 0 ? 0.72 : 0.30) * (0.78 + 0.22 * Math.sin(t * 2.1 + i));
    pGlow(c, r, g, b, X, Y, sz * 2.2, al * 0.36);
    pGlow(c, r, g, b, X, Y, sz, al);
  }

  // pulsing golden topper
  pProject(cx, by, SS, FB_YAW, 0, CFG.STAR_Y, 0, out);
  {
    const sp = SS * out[3];
    const pulse = 0.95 + 0.05 * Math.sin(t * 1.7) + Math.min(0.35, state.starPulse * 0.5);
    pGlow(c, 255, 222, 162, out[0], out[1], sp * 2.2 * pulse, 0.17 + 0.07 * state.light);
    pGlow(c, 255, 236, 198, out[0], out[1], sp * 0.64 * pulse, 0.72);
    pSparkle(c, out[0], out[1], sp * 1.28 * pulse, 0.94, '#ffe3ab');
    pSparkle(c, out[0], out[1], sp * 0.55 * pulse, 1.0, '#fff4da');
  }

  // ---- screen-space: a handful of twinkling sky stars and softly falling snow ----
  const A = GEO.ambient;
  for (let k = 0; k < fb2d.skyIdx.length; k++) {
    const i = fb2d.skyIdx[k];
    pProject(cx, by, SS, FB_YAW, A.pos[i * 3], A.pos[i * 3 + 1], A.pos[i * 3 + 2], out);
    const tw = 0.5 + 0.5 * Math.sin(t * (0.9 + (i % 9) * 0.11) + i * 0.73);
    pGlow(c, A.col[i * 4] * 255, A.col[i * 4 + 1] * 255, A.col[i * 4 + 2] * 255, out[0], out[1],
      Math.max(1.6, A.meta[i * 4] * SS * 2.7 * out[3]), A.col[i * 4 + 3] * (0.18 + 0.46 * tw));
  }
  if (state.snowOn && fb2d.flakes) {
    for (let k = 0; k < fb2d.flakes.length; k++) {
      const f = fb2d.flakes[k];
      if (dt > 0) {
        f.y += f.v * dt;
        f.x += Math.sin(t * 0.7 + f.ph) * f.sw * dt;
        if (f.y > ch + 8) { f.y = -8; f.x = Math.random() * cw; }
        if (f.x < -8) f.x = cw + 8; else if (f.x > cw + 8) f.x = -8;
      }
      pGlow(c, 226, 238, 255, f.x, f.y, f.r * 4.4, f.a);
      if (f.star) pSparkle(c, f.x, f.y, f.r * 2.2, 0.24 + 0.14 * Math.sin(t * 1.3 + f.ph), '#eef5ff');
    }
  }
  c.globalAlpha = 1;
}

/* ============================================================
   05-audio.js — synthesized music-box serenade (no audio files)
   ============================================================ */
const MELODY = [            // Jingle Bells chorus, C major, eighth notes (0 = rest)
  76, 76, 76, 0, 76, 76, 76, 0, 76, 79, 72, 74, 76, 0, 0, 0,
  77, 77, 77, 77, 77, 76, 76, 76, 76, 74, 74, 76, 74, 0, 79, 0,
  76, 76, 76, 0, 76, 76, 76, 0, 76, 79, 72, 74, 76, 0, 0, 0,
  77, 77, 77, 77, 77, 76, 76, 76, 76, 79, 79, 77, 74, 0, 72, 0
];
const BASS = [[48, 55], [48, 55], [48, 55], [48, 55], [53, 48], [48, 55], [43, 50], [48, 55]];
const PENTA = [72, 74, 76, 79, 81, 84, 86, 88];

const audio = {
  ctx: null, out: null, wet: null, noiseBuf: null,
  muted: false, playing: false, timer: 0, idx: 0, beat: 0, nextT: 0, queue: [],

  /* must be called from a user gesture at least once */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended' && !state.paused && !document.hidden) { try { this.ctx.resume(); } catch (e) {} }
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try { this.ctx = new AC(); } catch (e) { this.ctx = null; return false; }
    const ctx = this.ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 18; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    this.out = ctx.createGain();
    this.out.gain.value = this.muted ? 0 : 0.85;
    this.out.connect(comp); comp.connect(ctx.destination);
    // airy music-box echo
    const delay = ctx.createDelay(1.0), fb = ctx.createGain(), lp = ctx.createBiquadFilter();
    delay.delayTime.value = 0.31; fb.gain.value = 0.32; lp.type = 'lowpass'; lp.frequency.value = 2400;
    this.wet = ctx.createGain(); this.wet.gain.value = 0.42;
    this.wet.connect(delay); delay.connect(lp); lp.connect(fb); fb.connect(delay); lp.connect(this.out);
    const len = ctx.sampleRate;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return true;
  },
  setMuted(m) {
    this.muted = m;
    if (this.out) { try { this.out.gain.setTargetAtTime(m ? 0 : 0.85, this.ctx.currentTime, 0.03); } catch (e) {} }
  },
  suspend() { if (this.ctx && this.ctx.state === 'running') { try { this.ctx.suspend(); } catch (e) {} } },
  resume() { if (this.ctx && this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch (e) {} } },

  /* one music-box note: fundamental + two bell partials */
  box(when, midi, vel, dur, dry) {
    if (!this.ctx) return;
    const ctx = this.ctx, f = 440 * Math.pow(2, (midi - 69) / 12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(vel, when + 0.006);
    g.gain.exponentialRampToValueAtTime(vel * 0.35, when + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    const parts = [[1, 1], [2, 0.28], [6.27, 0.1]];
    for (let i = 0; i < parts.length; i++) {
      const o = ctx.createOscillator(), pg = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f * parts[i][0]; pg.gain.value = parts[i][1];
      o.connect(pg); pg.connect(g); o.start(when); o.stop(when + dur + 0.05);
    }
    g.connect(this.out);
    if (!dry) g.connect(this.wet);
  },
  bass(when, midi, vel, dur) {
    if (!this.ctx) return;
    const ctx = this.ctx, f = 440 * Math.pow(2, (midi - 69) / 12);
    const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    o.type = 'triangle'; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.value = 520;
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(vel, when + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(lp); lp.connect(g); g.connect(this.out);
    o.start(when); o.stop(when + dur + 0.05);
  },
  tone(when, f0, f1, dur, vel, type) {
    if (!this.ctx) return;
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, when);
    o.frequency.exponentialRampToValueAtTime(f1, when + dur);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(vel, when + Math.min(0.02, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(g); g.connect(this.out); g.connect(this.wet);
    o.start(when); o.stop(when + dur + 0.05);
  },
  noise(when, dur, type, f0, f1, vel, dest) {
    if (!this.ctx) return;
    const ctx = this.ctx, s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noiseBuf; s.loop = true;
    fl.type = type; fl.Q.value = 0.9;
    fl.frequency.setValueAtTime(f0, when);
    fl.frequency.exponentialRampToValueAtTime(f1, when + dur);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(vel, when + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    s.connect(fl); fl.connect(g); g.connect(dest || this.out);
    s.start(when, Math.random() * 0.5); s.stop(when + dur + 0.05);
  },
  run(notes, gap, vel, dur) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < notes.length; i++) this.box(t + i * gap, notes[i], vel * (1 - 0.4 * (i / notes.length)), dur);
  },

  /* background music: schedule 0.35 s ahead; notes pulse the three rings */
  playMusic() {
    if (!this.ctx || this.playing) return;
    this.playing = true; this.idx = 0; this.beat = 0;
    this.nextT = this.ctx.currentTime + 0.3;
    this.timer = setInterval(() => this.schedule(), 60);
  },
  schedule() {
    if (!this.playing || !this.ctx) return;
    const step = 60 / 132 / 2;
    while (this.nextT < this.ctx.currentTime + 0.35) {
      const i = this.idx % MELODY.length, m = MELODY[i];
      if (m) {
        this.box(this.nextT, m, 0.15, 1.3);
        this.queue.push({ t: this.nextT, ring: m % 3 });
      }
      if (i % 2 === 0) {
        const b = BASS[(this.beat >> 1) % BASS.length];
        if (this.beat % 4 === 0) this.bass(this.nextT, b[0], 0.2, step * 3.6);
        else this.bass(this.nextT, b[1], 0.15, step * 3.6);
        this.beat++;
      }
      this.idx++;
      this.nextT += step;
    }
  },
  stopMusic() {
    this.playing = false;
    clearInterval(this.timer);
    this.queue.length = 0;
  },

  sfx: {
    ignite() {
      if (!audio.ctx) return;
      audio.run([48, 55, 60, 64, 67, 72, 76, 79, 84, 88], 0.12, 0.16, 2.4);
      const t = audio.ctx.currentTime;
      audio.bass(t, 36, 0.32, 3.0); audio.bass(t + 1.4, 43, 0.24, 2.2);
      audio.noise(t, 2.0, 'highpass', 5200, 9000, 0.03);
    },
    star() {
      if (!audio.ctx) return;
      const t = audio.ctx.currentTime;
      audio.tone(t, 2400, 720, 1.1, 0.045);
      audio.noise(t, 0.8, 'bandpass', 700, 2600, 0.035);
    },
    pluck(i) {
      if (!audio.ctx) return;
      const t = audio.ctx.currentTime;
      audio.box(t, PENTA[(i + 7) % PENTA.length], 0.24, 2.0);
      audio.box(t + 0.02, PENTA[(i + 7) % PENTA.length] + 12, 0.06, 1.4);
    },
    wish() { if (audio.ctx) audio.run([91, 96, 100], 0.18, 0.14, 2.6); },
    share() { if (audio.ctx) audio.run([79, 84, 88, 91], 0.09, 0.13, 1.6); },
    shape() { if (audio.ctx) audio.run([72, 79, 84], 0.11, 0.11, 1.5); }
  }
};

/* ============================================================
   06-app.js — wishes, lanterns, UI, loop, boot
   ============================================================ */

/* ---------------- wishes ---------------- */
const WISH_KEY = 'aurora-wish-tree-wishes-v2';
const BASE_WISH_COUNT = 1286;
const MAX_USER_WISHES = 30;
const WISH_TAG_MAX = 4;
const SEED_WISHES = [
  { id: 's1', name: '晚星', text: '愿家人平安喜乐，岁岁常相见。', own: false },
  { id: 's2', name: '小鹿', text: '希望明年此时，我们仍然在一起。', own: false },
  { id: 's3', name: '阿澈', text: '愿所有的努力，都在新一年开花结果。', own: false },
  { id: 's4', name: '松果', text: '世界很大，愿你始终被温柔以待。', own: false },
  { id: 's5', name: '南栀', text: '愿冬夜有灯，归途有雪，所念皆如愿。', own: false },
  { id: 's6', name: '北岛', text: '希望每一个认真生活的人，都被生活温柔拥抱。', own: false }
];
const userWishes = [];

const elWishCount = $('#wishCount'), elTicker = $('#wishTicker'), elTickerText = $('#tickerText'), elTickerBy = $('#tickerBy');
const elWishName = $('#wishName'), elWishInput = $('#wishInput'), elWishCounter = $('#wishCounter'), elWishError = $('#wishError'), elWishForm = $('#wishForm');
const elWishGrid = $('#wishGrid'), elWishWallSub = $('#wishWallSub'), elShareImage = $('#shareImage'), elShareDownload = $('#shareDownload'), elShareWishText = $('#shareWishText'), elShareTitle = $('#shareTitle');
const elWishHang = $('#wishHang');
const wishTags = [];

function formatCount(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function allWishes() { return userWishes.slice().reverse().concat(SEED_WISHES); }
function countWishes() { return BASE_WISH_COUNT + userWishes.length; }
function findWish(id) { const all = allWishes(); for (let i = 0; i < all.length; i++) if (all[i].id === id) return all[i]; return null; }

function loadWishes() {
  userWishes.length = 0;
  try {
    const raw = localStorage.getItem(WISH_KEY);
    if (!raw) return;
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return;
    arr.slice(-MAX_USER_WISHES).forEach(function (w, i) {
      if (!w || typeof w.text !== 'string') return;
      const text = w.text.replace(/\s+/g, ' ').trim().slice(0, 60);
      if (!text) return;
      const name = String(w.name || '').replace(/\s+/g, ' ').trim().slice(0, 12) || '一位许愿的人';
      userWishes.push({ id: String(w.id || ('w-' + Date.now().toString(36) + '-' + i)), name: name, text: text, own: true });
    });
  } catch (e) { /* private mode / corrupt data — seeds still work */ }
}
function saveWishes() {
  try {
    localStorage.setItem(WISH_KEY, JSON.stringify(userWishes.map(function (w) { return { id: w.id, name: w.name, text: w.text }; })));
  } catch (e) {}
}
function addWishRecord(name, text) {
  const w = {
    id: 'w-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1679616).toString(36),
    name: (name || '').trim().slice(0, 12) || '一位许愿的人',
    text: text.trim().slice(0, 60), own: true
  };
  userWishes.push(w);
  while (userWishes.length > MAX_USER_WISHES) userWishes.shift();
  saveWishes();
  return w;
}

/* ---------------- toast / ticker ---------------- */
let toastTimer = 0;
function showToast(text, ms) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = text;
  el.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { el.classList.remove('is-on'); }, ms || 3000);
}

let tickerIdx = 0, tickerBusy = false, tickerTimer = 0;
function setTickerNow() {
  const list = allWishes();
  if (!list.length) return;
  const w = list[tickerIdx % list.length];
  if (elTickerText) elTickerText.textContent = '“' + w.text + '”';
  if (elTickerBy) elTickerBy.textContent = '— ' + w.name;
}
function tickerStep() {
  if (tickerBusy || state.overlay || !state.ready) return;
  tickerBusy = true;
  if (elTicker) elTicker.classList.add('is-fading');
  setTimeout(function () {
    tickerIdx = (tickerIdx + 1) % allWishes().length;
    setTickerNow();
    if (elTicker) elTicker.classList.remove('is-fading');
    tickerBusy = false;
  }, 430);
}

/* ---------------- wish lanterns on the tree ---------------- */
function wishTagSlots() {
  if (state.compact) return [];
  if (state.stacked) return [{ t: 0.84, side: 0 }];
  const right = [{ t: 0.50, side: 1 }, { t: 0.69, side: 1 }];
  const left = [{ t: 0.40, side: -1 }, { t: 0.58, side: -1 }];
  const hero = $('#hero');
  const hr = hero ? hero.getBoundingClientRect().right : 0;
  const cx = view.w * 0.5 + view.w * (view.w >= 1180 ? 0.118 : 0.105);
  let minLeft = Infinity;
  for (let i = 0; i < left.length; i++) {
    const r = CFG.R * (1 - left[i].t) * tierFactor(left[i].t) * 1.045;
    minLeft = Math.min(minLeft, cx - r * view.fitScale);
  }
  if (minLeft - 238 > hr + 14) return right.concat(left);
  return right;
}
function buildWishTags() {
  if (wishTags.length || !elWishHang) return;
  for (let i = 0; i < WISH_TAG_MAX; i++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'wish-tag';
    const dot = document.createElement('span'); dot.className = 'wish-tag__dot'; dot.setAttribute('aria-hidden', 'true');
    const txt = document.createElement('span'); txt.className = 'wish-tag__text';
    const nm = document.createElement('span'); nm.className = 'wish-tag__name';
    b.appendChild(dot); b.appendChild(txt); b.appendChild(nm);
    b.addEventListener('click', function () {
      const w = b._wish;
      if (w) showToast('“' + w.text + '” — ' + w.name, 5200);
    });
    elWishHang.appendChild(b);
    wishTags.push(b);
  }
}
function syncWishTags() {
  if (!wishTags.length) return;
  const slots = wishTagSlots(), list = allWishes();
  for (let i = 0; i < wishTags.length; i++) {
    const tag = wishTags[i], slot = slots[i], w = list[i];
    if (!slot || !w) { tag.classList.remove('is-on'); tag._slot = null; tag.hidden = true; continue; }
    tag.hidden = false;
    tag._slot = slot; tag._wish = w;
    tag.className = 'wish-tag wish-tag--' + (slot.side > 0 ? 'right' : slot.side < 0 ? 'left' : 'center');
    tag.querySelector('.wish-tag__text').textContent = '“' + w.text + '”';
    tag.querySelector('.wish-tag__name').textContent = w.name;
    tag.title = '“' + w.text + '” — ' + w.name;
    tag.setAttribute('aria-label', '心愿：' + w.text + '。许愿人：' + w.name + '。点击展开。');
  }
  updateWishTags();
}
function updateWishTags() {
  if (!wishTags.length) return;
  const baseOn = state.ready && state.engine === 'webgl' && state.shape < 0.12 && !state.overlay;
  const out = [0, 0, 0];
  for (let i = 0; i < wishTags.length; i++) {
    const tag = wishTags[i];
    let on = false;
    if (baseOn && tag._slot && !tag.hidden) {
      const slot = tag._slot, t = slot.t;
      const ang = slot.side === 0 ? state.azimuth + 0.10 * Math.sin(state.time * 0.35) : state.azimuth + slot.side * (PI / 2 - 0.11);
      const rr = CFG.R * (1 - t) * tierFactor(t) * 1.045;
      const pr = project(Math.sin(ang) * rr, t * CFG.H, Math.cos(ang) * rr, out);
      if (pr) {
        const x = pr[0], y = pr[1];
        let ok = x > 16 && x < view.w - 16 && y > 66 && y < view.h - 96;
        if (slot.side > 0) ok = ok && x + 230 < view.w - 8;
        if (slot.side < 0) ok = ok && x - 230 > 8;
        if (slot.side === 0) ok = ok && y > 70 && y < view.h - 110;
        if (ok) { on = true; tag.style.left = x.toFixed(1) + 'px'; tag.style.top = y.toFixed(1) + 'px'; }
      }
    }
    if (tag.classList.contains('is-on') !== on) tag.classList.toggle('is-on', on);
  }
}

/* ---------------- wish wall ---------------- */
function renderWishWall() {
  if (!elWishGrid) return;
  elWishGrid.textContent = '';
  const list = allWishes();
  for (let i = 0; i < list.length; i++) {
    const w = list[i];
    const card = document.createElement('article');
    card.className = 'wish-card' + (w.own ? ' wish-card--mine' : '');
    const mark = document.createElement('div'); mark.className = 'wish-card__mark'; mark.setAttribute('aria-hidden', 'true'); mark.textContent = '“';
    const text = document.createElement('p'); text.className = 'wish-card__text'; text.textContent = '“' + w.text + '”';
    const foot = document.createElement('div'); foot.className = 'wish-card__foot';
    const by = document.createElement('span'); by.className = 'wish-card__by'; by.textContent = '— ' + w.name;
    const tools = document.createElement('div'); tools.className = 'wish-card__tools';
    if (w.own) {
      const badge = document.createElement('span'); badge.className = 'wish-card__badge'; badge.textContent = '我的心愿';
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'wish-card__share'; btn.textContent = '生成分享图'; btn.setAttribute('data-id', w.id);
      btn.setAttribute('aria-label', '为这条心愿生成星愿卡');
      tools.appendChild(badge); tools.appendChild(btn);
    }
    foot.appendChild(by); foot.appendChild(tools);
    card.appendChild(mark); card.appendChild(text); card.appendChild(foot);
    elWishGrid.appendChild(card);
  }
  if (elWishWallSub) elWishWallSub.textContent = '已有 ' + formatCount(countWishes()) + ' 颗星，在极光下为心愿而亮。';
}

/* ---------------- shared UI sync ---------------- */
function syncWishUI() {
  if (elWishCount) elWishCount.textContent = formatCount(countWishes());
  setTickerNow();
  if (wishTags.length) syncWishTags();
  if (state.overlay === 'wall') renderWishWall();
}

/* ---------------- bursts (additive, tiny, never textured) ---------------- */
const burstParts = [];
function addBurst(x, y, z, vx, vy, vz, life, size, c) {
  if (burstParts.length >= CFG.BURST) burstParts.shift();
  burstParts.push({ x: x, y: y, z: z, vx: vx, vy: vy, vz: vz, age: 0, life: life, size: size, r: c[0], g: c[1], b: c[2] });
}
function updateBursts(dt) {
  if (!burstData) { state.burstActive = 0; return; }
  for (let i = burstParts.length - 1; i >= 0; i--) {
    const p = burstParts[i];
    p.age += dt;
    if (p.age >= p.life) { burstParts.splice(i, 1); continue; }
    p.vy -= 1.25 * dt;
    const drag = Math.exp(-dt * 1.15);
    p.vx *= drag; p.vy *= drag; p.vz *= drag;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
  }
  const n = Math.min(burstParts.length, CFG.BURST), d = burstData;
  for (let i = 0; i < n; i++) {
    const p = burstParts[i], o = i * 8, k = 1 - p.age / p.life;
    d[o] = p.x; d[o + 1] = p.y; d[o + 2] = p.z;
    d[o + 3] = p.r * k; d[o + 4] = p.g * k; d[o + 5] = p.b * k; d[o + 6] = k;
    d[o + 7] = p.size * (0.55 + 0.45 * k);
  }
  if (burstData.length > n * 8) burstData.fill(0, n * 8);
  state.burstActive = n;
}

function burstTree() {
  const palette = [PAL.gold, PAL.warm, PAL.ice, PAL.teal, PAL.rose, PAL.white, PAL.violet];
  // a warm fountain from the top of the tree
  for (let i = 0; i < 84; i++) {
    const t = 0.62 + Math.random() * 0.34;
    const th = Math.random() * TAU, rr = CFG.R * (1 - t) * tierFactor(t) * (0.4 + Math.random() * 0.7);
    addBurst(Math.sin(th) * rr, t * CFG.H + 0.1, Math.cos(th) * rr,
      (Math.random() - 0.5) * 1.2, 0.8 + Math.random() * 1.9, (Math.random() - 0.5) * 1.2,
      1.0 + Math.random() * 1.1, 0.06 + Math.random() * 0.08, palette[i % palette.length]);
  }
  // a starburst around the topper
  for (let i = 0; i < 64; i++) {
    const a = Math.random() * TAU, b = (Math.random() - 0.3) * 1.2, sp = 0.5 + Math.random() * 1.5;
    addBurst((Math.random() - 0.5) * 0.3, CFG.STAR_Y + 0.1, (Math.random() - 0.5) * 0.3,
      Math.cos(a) * Math.cos(b) * sp, Math.sin(b) * sp + 0.5, Math.sin(a) * Math.cos(b) * sp,
      0.8 + Math.random() * 0.9, 0.055 + Math.random() * 0.075, i % 3 === 0 ? PAL.warm : PAL.gold);
  }
  // drifting sparks over the lower branches
  for (let i = 0; i < 46; i++) {
    const hf = 0.06 + Math.random() * 0.6, th = Math.random() * TAU, rr = CFG.R * (1 - hf) * tierFactor(hf);
    addBurst(Math.sin(th) * rr, hf * CFG.H, Math.cos(th) * rr,
      Math.sin(th) * (0.15 + Math.random() * 0.5), 0.2 + Math.random() * 0.6, Math.cos(th) * (0.15 + Math.random() * 0.5),
      1.2 + Math.random() * 1.0, 0.05 + Math.random() * 0.065, palette[(i * 3) % palette.length]);
  }
}

/* ---------------- ignite / shape / view / toggles ---------------- */
let igniteLabelTimer = 0;
function ignite() {
  state.waveAge = 0; state.waveStrength = 1; state.wavePos = 0;
  state.lightTarget = 1; state.starPulse = 1; state.lastInteract = state.time;
  state.igniteCount++;
  burstTree();
  const label = $('#igniteLabel');
  if (label) {
    label.textContent = '星光已点亮';
    clearTimeout(igniteLabelTimer);
    igniteLabelTimer = setTimeout(function () { label.textContent = '再次点亮'; }, 3200);
  }
  audio.sfx.ignite();
  showToast('星光已点亮，愿此刻的心愿都被听见。', 3600);
}

function setHint(text) { const el = $('#hintText'); if (el) el.textContent = text; }
function updateShapeButtons() {
  const btns = document.querySelectorAll('#shapeSwitch button');
  for (let i = 0; i < btns.length; i++) btns[i].setAttribute('aria-pressed', String(Number(btns[i].getAttribute('data-shape')) === state.shapeTarget));
}
function setShape(i) {
    if (state.engine === '2d') { showToast('当前为轻量 2D 树景，仍可写下心愿和生成星愿卡。', 2800); return; }
  i = Math.max(0, Math.min(2, i | 0));
  if (i === state.shapeTarget) return;
  state.shapeTarget = i; state.lastInteract = state.time;
  updateShapeButtons();
  if (i === 0) { setHint('拖动旋转 · 滚轮缩放 · 点击树身点亮'); showToast('回到圣诞树。', 2000); }
  else if (i === 1) { setHint('心愿已汇成一颗星，悬在冬夜中央。'); showToast('心愿已汇成一颗星，悬在冬夜中央。', 3200); }
  else { setHint('一点点喜欢，汇成一颗爱心。'); showToast('一点点喜欢，汇成了一颗爱心。', 3200); }
  audio.sfx.shape();
}

function clampZoom() {
  const lo = 9.4 / view.fitDist, hi = 21.5 / view.fitDist;
  state.zoomTarget = clamp(state.zoomTarget, lo, hi);
  state.zoom = clamp(state.zoom, lo, hi);
}
function resetView() {
  state.azimuthTarget = 0.46; state.polarTarget = 1.48; state.zoomTarget = 1; state.lastInteract = state.time;
  clampZoom();
  showToast('视角已归位。', 1800);
}

function toggleSnow() {
  state.snowOn = !state.snowOn;
  const b = $('#snowBtn');
  if (b) { b.classList.toggle('is-on', state.snowOn); b.setAttribute('aria-pressed', String(state.snowOn)); }
  showToast(state.snowOn ? '雪又落下来了。' : '雪停了，静静看一会儿树吧。', 2200);
  state.lastInteract = state.time;
}
function toggleMusic() {
  const b = $('#musicBtn');
  if (!state.musicOn) {
    if (!audio.ensure() || !audio.ctx) { showToast('这个浏览器不支持声音，但仍可在星河里许愿。', 3200); return; }
    audio.playMusic(); state.musicOn = true;
    if (b) b.setAttribute('aria-pressed', 'true');
    showToast('八音盒已响起。', 2400);
  } else {
    audio.stopMusic(); state.musicOn = false;
    if (b) b.setAttribute('aria-pressed', 'false');
    showToast('音乐已静音。', 2000);
  }
}
function toggleFullscreen() {
  const root = document.documentElement;
  if (!document.fullscreenElement) {
    if (root.requestFullscreen) root.requestFullscreen().catch(function () { showToast('当前浏览器不允许进入全屏。', 2400); });
    else showToast('当前浏览器不支持全屏。', 2400);
  } else if (document.exitFullscreen) document.exitFullscreen().catch(function () {});
  state.lastInteract = state.time;
}

/* ---------------- overlays, wish form, share ---------------- */
const OVERLAY_SEL = { wish: '#wishOverlay', wall: '#wallOverlay', share: '#shareOverlay' };
let overlayOpener = null, shareOrigin = 'wish', currentShareWish = null, uiBound = false;

function currentOverlayEl() { return state.overlay ? $(OVERLAY_SEL[state.overlay]) : null; }
function openOverlay(name, opts) {
  opts = opts || {};
  if (state.overlay === name) return;
  if (state.overlay) closeOverlay(true);
  if (!opts.keepOpener) overlayOpener = document.activeElement;
  const el = $(OVERLAY_SEL[name]);
  if (!el) return;
  if (name === 'wall') renderWishWall();
  if (name === 'wish') { elWishError.textContent = ''; updateWishCounter(); }
  el.hidden = false;
  el.setAttribute('aria-hidden', 'false');
  el.classList.add('is-open');
  state.overlay = name; state.lastInteract = state.time; state.pointerDown = false; state.dragging = false;
  updateWishTags();
  const modal = el.querySelector('.modal');
  setTimeout(function () {
    if (state.overlay !== name) return;
    let target = modal;
    if (name === 'wish') target = elWishInput || modal;
    if (target) { try { target.focus({ preventScroll: true }); } catch (e) { try { target.focus(); } catch (e2) {} } }
  }, 70);
}
function closeOverlay(silent) {
  if (!state.overlay) return;
  const el = currentOverlayEl();
  if (el) { el.classList.remove('is-open'); el.hidden = true; el.setAttribute('aria-hidden', 'true'); }
  state.overlay = null; state.lastInteract = state.time;
  if (!silent) {
    if (overlayOpener && document.contains(overlayOpener) && overlayOpener.focus) {
      try { overlayOpener.focus({ preventScroll: true }); } catch (e) {}
    }
    overlayOpener = null;
  }
  updateWishTags();
}
function closeShareFlow(openWish) {
  if (state.overlay !== 'share') return;
  if (openWish) { closeOverlay(true); openOverlay('wish', { keepOpener: true }); }
  else if (shareOrigin === 'wall') { closeOverlay(true); openOverlay('wall', { keepOpener: true }); }
  else closeOverlay(false);
}

function openShareForWish(wish, origin) {
  if (!wish) return;
  shareOrigin = origin || 'wish'; currentShareWish = wish;
  let url = '';
  try {
    const cv = makeSharePoster(wish);
    url = cv.toDataURL('image/png');
  } catch (e) {
    console.error('[极光星愿] poster failed', e);
    showToast('星愿卡生成失败，请稍后再试一次。', 3000);
    return;
  }
  elShareImage.src = url;
  elShareImage.alt = '星愿卡：' + wish.text + ' — ' + wish.name;
  elShareDownload.href = url;
  elShareDownload.setAttribute('download', 'aurora-wish-' + String(wish.id || 'card').replace(/[^a-zA-Z0-9-]/g, '').slice(-16) + '.png');
  elShareWishText.textContent = '“' + wish.text + '”';
  if (elShareTitle) elShareTitle.textContent = wish.own ? '你的星愿卡已生成' : '极光下的一份心愿';
  if (state.overlay) closeOverlay(true);
  openOverlay('share', { keepOpener: true });
  audio.sfx.share();
}

function handleWishSubmit(ev) {
  if (ev) ev.preventDefault();
  const text = elWishInput.value.replace(/\s+/g, ' ').trim();
  const name = elWishName.value.replace(/\s+/g, ' ').trim().slice(0, 12);
  if (!text) { setWishError('写下一句心愿，再把它挂上枝头。'); try { elWishInput.focus(); } catch (e) {} return; }
  if (text.length > 60) { setWishError('心愿最多 60 个字，请删去一些。'); return; }
  audio.ensure();
  const wish = addWishRecord(name, text);
  elWishInput.value = ''; elWishName.value = '';
  updateWishCounter(); setWishError('');
  audio.sfx.wish();
  syncWishUI();
  openShareForWish(wish, 'wish');
  showToast('心愿已挂上树梢，星愿卡也为你生成好了。', 3600);
}
function setWishError(msg) {
  if (!elWishError) return;
  elWishError.textContent = msg || '';
  if (msg) { elWishError.classList.remove('is-shake'); void elWishError.offsetWidth; elWishError.classList.add('is-shake'); }
}
function updateWishCounter() {
  if (!elWishInput || !elWishCounter) return;
  if (elWishInput.value.length > 60) elWishInput.value = elWishInput.value.slice(0, 60);
  elWishCounter.textContent = elWishInput.value.length + ' / 60';
}

/* ---------------- pointer / wheel / keyboard ---------------- */
const ptr = { id: -1, x: 0, y: 0, sx: 0, sy: 0, t: 0 };
function isHotAt(x, y) {
  if (state.overlay) return false;
  const c = project(0, CFG.STAR_Y, 0, [0, 0, 0]);
  if (c && Math.hypot(x - c[0], y - c[1]) < 46) return true;
  return rayHitsTree(x, y);
}
function onPointerDown(e) {
  if (state.overlay) return;
  if (e.button !== undefined && e.button !== 0) return;
  if (e.isPrimary === false) return;
  const t = e.target;
  if (t && t.closest && t.closest('button,a,input,textarea,select,label,.topbar,.hero,.shape-switch,.wish-tag,.overlay,.toast,#loader')) return;
  state.pointerDown = true; state.dragging = false;
  ptr.id = e.pointerId; ptr.x = e.clientX; ptr.y = e.clientY; ptr.sx = e.clientX; ptr.sy = e.clientY; ptr.t = performance.now();
  state.lastInteract = state.time;
}
function onPointerMove(e) {
  if (state.pointerDown && e.pointerId === ptr.id) {
    const dx = e.clientX - ptr.x, dy = e.clientY - ptr.y;
    if (!state.dragging && Math.abs(e.clientX - ptr.sx) + Math.abs(e.clientY - ptr.sy) > 6) {
      state.dragging = true;
      const cv = $('#scene'); if (cv) cv.classList.add('is-dragging');
    }
    if (state.dragging) {
      state.azimuthTarget -= dx * 0.0052;
      state.polarTarget = clamp(state.polarTarget - dy * 0.0030, 1.26, 1.62);
      if (state.azimuthTarget > TAU * 8) { state.azimuthTarget -= TAU * 8; state.azimuth -= TAU * 8; }
      if (state.azimuthTarget < -TAU * 8) { state.azimuthTarget += TAU * 8; state.azimuth += TAU * 8; }
      state.lastInteract = state.time;
    }
    ptr.x = e.clientX; ptr.y = e.clientY;
    return;
  }
  if (e.pointerType === 'mouse' && !state.overlay) {
    const hot = isHotAt(e.clientX, e.clientY);
    const cv = $('#scene');
    if (cv) cv.classList.toggle('is-hot', hot);
    state.hoverHot = hot;
  }
}
function onPointerUp(e) {
  if (!state.pointerDown || e.pointerId !== ptr.id) return;
  state.pointerDown = false;
  const wasDragging = state.dragging;
  state.dragging = false;
  const cv = $('#scene'); if (cv) cv.classList.remove('is-dragging');
  ptr.id = -1;
  if (!wasDragging && performance.now() - ptr.t < 650) {
    const x = e.clientX, y = e.clientY;
    if (isHotAt(x, y)) { audio.ensure(); ignite(); }
  }
}
function onPointerCancel(e) {
  if (e.pointerId !== ptr.id) return;
  state.pointerDown = false; state.dragging = false; ptr.id = -1;
  const cv = $('#scene'); if (cv) cv.classList.remove('is-dragging');
}
function onWheel(e) {
  if (state.overlay) return;
  if (e.target && e.target.closest && e.target.closest('.modal,.overlay')) return;
  e.preventDefault();
  const f = Math.exp((e.deltaY || 0) * 0.0009);
  state.zoomTarget = clamp(state.zoomTarget * f, 9.4 / view.fitDist, 21.5 / view.fitDist);
  state.lastInteract = state.time;
}
function onKeyDown(e) {
  if (e.key === 'Escape') {
    if (state.overlay) {
      e.preventDefault();
      if (state.overlay === 'share') closeShareFlow(false); else closeOverlay(false);
    }
    return;
  }
  if (state.overlay) {
    if (e.key === 'Tab') {
      const el = currentOverlayEl();
      const modal = el ? el.querySelector('.modal') : null;
      if (!modal) return;
      const f = Array.prototype.slice.call(modal.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])'))
        .filter(function (n) { return n.getClientRects().length > 0; });
      if (!f.length) { e.preventDefault(); modal.focus(); return; }
      const first = f[0], last = f[f.length - 1], active = document.activeElement;
      if (e.shiftKey) { if (active === first || !modal.contains(active)) { e.preventDefault(); last.focus(); } }
      else if (active === last || !modal.contains(active)) { e.preventDefault(); first.focus(); }
    }
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
  const k = (e.key || '').toLowerCase();
  if (k === '1' || k === '2' || k === '3') { audio.ensure(); setShape(Number(k) - 1); }
  else if (k === 'r') resetView();
  else if (k === 'm') toggleMusic();
  else if (k === 'n') toggleSnow();
  else if (k === 'f') toggleFullscreen();
}

function bindUI() {
  if (uiBound) return; uiBound = true;
  const igniteBtn = $('#igniteBtn');
  if (igniteBtn) igniteBtn.addEventListener('click', function () { audio.ensure(); ignite(); });
  const shapeBtns = document.querySelectorAll('#shapeSwitch button');
  for (let i = 0; i < shapeBtns.length; i++) {
    shapeBtns[i].addEventListener('click', function () { audio.ensure(); setShape(Number(shapeBtns[i].getAttribute('data-shape'))); });
  }
  const openers = ['#openWishBtn', '#wishHeroBtn'];
  for (let i = 0; i < openers.length; i++) { const b = $(openers[i]); if (b) b.addEventListener('click', function () { openOverlay('wish'); }); }
  const fromWish = $('#openWishWallFromModal'); if (fromWish) fromWish.addEventListener('click', function () { closeOverlay(true); openOverlay('wall', { keepOpener: true }); });
  const fromWall = $('#writeFromWall'); if (fromWall) fromWall.addEventListener('click', function () { closeOverlay(true); openOverlay('wish', { keepOpener: true }); });
  const musicBtn = $('#musicBtn'); if (musicBtn) musicBtn.addEventListener('click', toggleMusic);
  const snowBtn = $('#snowBtn'); if (snowBtn) snowBtn.addEventListener('click', toggleSnow);
  const fsBtn = $('#fullscreenBtn'); if (fsBtn) fsBtn.addEventListener('click', toggleFullscreen);
  if (elWishForm) elWishForm.addEventListener('submit', handleWishSubmit);
  if (elWishInput) elWishInput.addEventListener('input', function () { updateWishCounter(); setWishError(''); });
  if (elWishName) elWishName.addEventListener('input', function () { setWishError(''); });
  if (elWishGrid) elWishGrid.addEventListener('click', function (e) {
    const btn = e.target && e.target.closest ? e.target.closest('.wish-card__share') : null;
    if (!btn) return;
    const w = findWish(btn.getAttribute('data-id'));
    if (w) openShareForWish(w, 'wall');
  });
  const shareClose = $('#shareClose'); if (shareClose) shareClose.addEventListener('click', function () { closeShareFlow(true); });
  if (elShareDownload) elShareDownload.addEventListener('click', function () { audio.sfx.share(); showToast('星愿卡正在保存…若未自动下载，请长按图片保存。', 3600); });
  // overlays: backdrop click + close buttons
  Object.keys(OVERLAY_SEL).forEach(function (name) {
    const el = $(OVERLAY_SEL[name]); if (!el) return;
    el.addEventListener('click', function (e) {
      if (e.target === el) { if (name === 'share') closeShareFlow(false); else closeOverlay(false); return; }
      const closeBtn = e.target.closest ? e.target.closest('[data-close]') : null;
      if (closeBtn) { if (name === 'share') closeShareFlow(false); else closeOverlay(false); }
    });
  });
  document.addEventListener('keydown', onKeyDown);
  window.addEventListener('pointerdown', onPointerDown, { passive: true });
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerup', onPointerUp, { passive: true });
  window.addEventListener('pointercancel', onPointerCancel, { passive: true });
  window.addEventListener('wheel', onWheel, { passive: false });
  document.addEventListener('fullscreenchange', function () {
    const b = $('#fullscreenBtn'); if (b) b.setAttribute('aria-pressed', String(!!document.fullscreenElement));
    setTimeout(function () { resizeGL(); clampZoom(); }, 120);
  });
  document.addEventListener('visibilitychange', function () {
    state.hidden = document.hidden;
    if (document.hidden) audio.suspend();
    else if (state.musicOn) audio.resume();
  });
  let rz = 0;
  window.addEventListener('resize', function () {
    if (rz) return;
    rz = requestAnimationFrame(function () { rz = 0; resizeGL(); clampZoom(); if (state.ready && state.engine === 'webgl') { updateCamera(0); renderFrame(0); } });
  });

  // initial button states
  updateShapeButtons();
  if (snowBtn) { snowBtn.classList.toggle('is-on', state.snowOn); snowBtn.setAttribute('aria-pressed', String(state.snowOn)); }
  updateWishCounter();
}

/* ---------------- frame loop ---------------- */
function perfTick(dt) {
  if (state.engine !== 'webgl' || state.reduced) return;
  state.perfT = (state.perfT || 0) + dt;
  state.perfN = (state.perfN || 0) + 1;
  if (state.perfT >= 2.2) {
    const fps = state.perfN / state.perfT;
    state.fps = fps; state.perfT = 0; state.perfN = 0;
    if (state.time > 5 && fps < 26 && state.quality > 0 && state.time - (state.lastDegrade || -99) > 3) {
      state.lastDegrade = state.time;
      state.quality--;
      resizeGL();
    }
  }
}
function renderFrame() {
  if (state.engine !== 'webgl') return;
  drawSceneGL();
  updateWishTags();
}
function animate(now) {
  requestAnimationFrame(animate);
  if (!state.ready) return;
  if (!state.lastT) state.lastT = now;
  let dt = (now - state.lastT) / 1000;
  state.lastT = now;
  if (dt > 0.05) dt = 0.05;
  if (dt < 0) dt = 0;
  state.dt = dt;
  state.frames++;
  if (state.engine === 'webgl') {
    if (!state.reduced) state.time += dt;
    // light smoothly warms the tree after ignition
    const target = state.lightTarget;
    state.light += (target - state.light) * (1 - Math.exp(-dt * 2.3));
    if (Math.abs(target - state.light) < 0.002) state.light = target;
    if (!state.reduced) {
      if (state.waveStrength > 0) {
        state.waveAge += dt;
        state.waveStrength = Math.max(0, 1 - state.waveAge / 3.0);
        state.wavePos = state.waveAge * 2.1;
        if (state.waveStrength === 0) state.wavePos = 0;
      }
      state.starPulse *= Math.exp(-dt * 1.7);
      if (state.starPulse < 0.002) state.starPulse = 0;
      if (!state.overlay && !state.dragging && state.time - state.lastInteract > 4.5) {
        state.azimuthTarget += dt * 0.055;
      }
      updateBursts(dt);
      if (audio.queue.length) {
        const nowA = audio.ctx ? audio.ctx.currentTime : 0;
        while (audio.queue.length && audio.queue[0].t <= nowA) audio.queue.shift();
        if (audio.queue.length > 96) audio.queue.splice(0, audio.queue.length - 96);
      }
    } else if (state.burstActive) { state.burstActive = 0; burstParts.length = 0; }
    state.shape += (state.shapeTarget - state.shape) * (1 - Math.exp(-dt * 3.3));
    if (Math.abs(state.shapeTarget - state.shape) < 0.0008) state.shape = state.shapeTarget;
    updateCamera(dt);
    renderFrame();
    perfTick(dt);
  }
}

/* ---------------- boot ---------------- */
function setLoader(text) { const el = $('#loaderText'); if (el && text) el.textContent = text; }

function waitFonts() {
  if (!document.fonts) return Promise.resolve();
  const jobs = [];
  try {
    jobs.push(document.fonts.load('600 44px "Noto Serif SC"', '极光星愿 圣诞快乐 岁岁平安 把心愿挂上圣诞树'));
    jobs.push(document.fonts.load('500 26px "Noto Serif SC"', '极光星愿 一位许愿的人'));
    jobs.push(document.fonts.load('700 40px "Noto Serif SC"', '极光星愿'));
    jobs.push(document.fonts.load('italic 500 24px "Cormorant Garamond"', 'NOËL jusit'));
    jobs.push(document.fonts.load('500 19px "Cormorant Garamond"', 'A WISH UNDER THE AURORA CHRISTMAS · 2026'));
    jobs.push(document.fonts.ready);
  } catch (e) {}
  return Promise.race([Promise.all(jobs), new Promise(function (res) { setTimeout(res, 2200); })]);
}

async function boot() {
  if (state.booted) return;
  state.booted = true;
  try {
    setLoader('正在收集星光…');
    genAllGeometry();
    loadWishes();
    setLoader('正在唤醒极光…');
    await waitFonts();
    state.fontsReady = true;
    bindUI();
    buildWishTags();
    const eng = initGL();
    state.engine = eng === 'webgl' ? 'webgl' : '2d';
    state.fallbackPoster = eng !== 'webgl';
    state.fallbackReason = eng;
    state.quality = 2;
    state.light = state.lightTarget = state.reduced ? 1 : 0.3;
    if (state.reduced) { const l = $('#igniteLabel'); if (l) l.textContent = '星光已点亮'; }
    clampZoom();
    resizeGL();
    if (state.fallbackPoster) {
      const sw = $('#shapeSwitch'); if (sw) sw.style.display = 'none';
      setHint(eng === 'software'
        ? '检测到浏览器未启用硬件加速，已切换为轻量动态树景 · 开启「图形加速」可体验完整 3D'
        : '当前浏览器不支持 WebGL，已切换为轻量动态树景 · 写下心愿和生成星愿卡仍可使用');
    }
    updateShapeButtons();
    syncWishUI();
    tickerIdx = 0; setTickerNow();
    state.ready = true;
    document.body.classList.add('is-ready');
    state.lastT = 0;
    if (state.engine === 'webgl') requestAnimationFrame(animate);
    else { updateCamera(0); updateWishTags(); }
    setLoader('星光已就位');
    setTimeout(tickerStep, 2400);
    tickerTimer = setInterval(tickerStep, 6800);
    // warm the poster art in idle time so the first wish opens instantly
    setTimeout(function () { try { buildPosterArt(); } catch (e) {} }, 3200);
  } catch (err) {
    console.error('[极光星愿] boot failed', err);
    document.body.classList.add('is-ready');
    const fb = $('#fallback');
    if (fb) fb.hidden = false;
  }
}

/* ---------------- public debug / test API ---------------- */
window.__AURORA__ = {
  ignite: ignite, setShape: setShape, resetView: resetView, toggleSnow: toggleSnow, toggleMusic: toggleMusic, toggleFullscreen: toggleFullscreen,
  openOverlay: openOverlay, closeOverlay: closeOverlay, openShareForWish: openShareForWish,
  addWish: function (text, name) {
    const w = addWishRecord(name || '', text || '愿这一夜星光，落进你的心里。');
    syncWishUI();
    return w;
  },
  getState: function () {
    return {
      ready: state.ready, engine: state.engine, fallbackPoster: state.fallbackPoster, fallbackReason: state.fallbackReason,
      fallbackAnimated: !!(fb2d && fb2d.running), fallbackMs: +(state.fb2dMs || 0).toFixed(2), renderer: glInfo.renderer, vendor: glInfo.vendor,
      quality: state.quality, dpr: state.dpr, width: state.width, height: state.height, stacked: state.stacked, compact: state.compact,
      fps: state.fps, frames: state.frames, time: state.time, particles: GEO.total, counts: GEO.counts,
      shape: state.shape, shapeTarget: state.shapeTarget, light: state.light, lightTarget: state.lightTarget,
      wishes: countWishes(), userWishes: userWishes.length, snowOn: state.snowOn, musicOn: state.musicOn, overlay: state.overlay,
      wishTags: wishTags.map(function (t) { return { on: t.classList.contains('is-on'), x: t.style.left, y: t.style.top, text: t.querySelector('.wish-tag__text').textContent }; }),
      fonts: document.fonts ? document.fonts.status : 'n/a', reduced: state.reduced, coarse: state.coarse, zoom: state.zoom
    };
  },
  setQuality: function (q) { state.quality = clamp(q | 0, 0, 2); resizeGL(); },
  posterInfo: function () {
    const cv = makeSharePoster(allWishes()[0]);
    const url = cv.toDataURL('image/png');
    return { w: cv.width, h: cv.height, len: url.length };
  }
};

boot();
})();

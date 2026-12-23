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

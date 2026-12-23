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

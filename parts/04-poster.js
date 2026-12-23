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

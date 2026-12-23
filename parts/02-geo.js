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

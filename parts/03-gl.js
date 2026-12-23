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

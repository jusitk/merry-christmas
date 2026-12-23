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

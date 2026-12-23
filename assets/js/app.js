/* =========================================================
   极光星愿 · 3D 粒子圣诞树
   Aurora Wish — built on the "星愿 / Wishful Christmas Tree" particle engine
   and reworked with a frozen-lake mirror, blue-spruce palette and wish lanterns.
   Third-party runtime: three.js r149 (see assets/vendor/three.min.js)
   ========================================================= */

(function () {
  "use strict";

  /* ------------------------------------------------------------------ */
  /* 0. Small helpers                                                     */
  /* ------------------------------------------------------------------ */

  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));
  const TAU = Math.PI * 2;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (edge0, edge1, value) => {
    const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const damp = (current, target, lambda, dt) => current + (target - current) * (1 - Math.exp(-lambda * dt));
  const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hexToRgb(hex) {
    return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
  }

  function mixColor(a, b, t) {
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  }

  function pickColor(palette, rand) {
    let total = 0;
    for (let i = 0; i < palette.length; i++) total += palette[i][1];
    let r = rand() * total;
    for (let i = 0; i < palette.length; i++) {
      const entry = palette[i];
      r -= entry[1];
      if (r <= 0) {
        const c = hexToRgb(entry[0]);
        const b = entry[2] === undefined ? 1 : entry[2];
        return [c[0] * b, c[1] * b, c[2] * b];
      }
    }
    const last = palette[palette.length - 1];
    const c = hexToRgb(last[0]);
    const b = last[2] === undefined ? 1 : last[2];
    return [c[0] * b, c[1] * b, c[2] * b];
  }

  function formatCount(n) {
    return Math.round(n).toLocaleString("en-US");
  }

  function createSvgIcon(symbolId, className) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", className || "icon");
    svg.setAttribute("aria-hidden", "true");
    const use = document.createElementNS(ns, "use");
    use.setAttribute("href", "#" + symbolId);
    svg.appendChild(use);
    return svg;
  }

  /* ------------------------------------------------------------------ */
  /* 1. DOM references                                                    */
  /* ------------------------------------------------------------------ */

  const app = $("#app");
  const canvas = $("#scene");
  const loader = $("#loader");
  const loaderBar = $("#loaderBar");
  const loaderStatus = $("#loaderStatus");
  const loaderPct = $("#loaderPct");
  const fallback = $("#fallback");
  const fallbackReload = $("#fallbackReload");

  const musicBtn = $("#musicBtn");
  const snowBtn = $("#snowBtn");
  const fullscreenBtn = $("#fullscreenBtn");
  const fullscreenIconUse = $("#fullscreenIconUse");
  const fullscreenLabel = $("#fullscreenLabel");

  const openWishBtn = $("#openWishBtn");
  const wishHeroBtn = $("#wishHeroBtn");
  const igniteBtn = $("#igniteBtn");
  const igniteLabel = $("#igniteLabel");
  const wishTicker = $("#wishTicker");
  const wishTickerText = $("#wishTickerText");

  const shapeSwitch = $("#shapeSwitch");
  const shapeThumb = $("#shapeThumb");
  const shapeButtons = $$(".shape-btn", shapeSwitch);

  const wishCount = $("#wishCount");
  const openWishWallBtn = $("#openWishWallBtn");
  const toast = $("#toast");

  const wishOverlay = $("#wishOverlay");
  const wishForm = $("#wishForm");
  const wishName = $("#wishName");
  const wishText = $("#wishText");
  const wishCounter = $("#wishCounter");
  const wishError = $("#wishError");
  const openWishWallFromModal = $("#openWishWallFromModal");

  const wallOverlay = $("#wallOverlay");
  const wallCount = $("#wallCount");
  const wishGrid = $("#wishGrid");
  const openWishFromWall = $("#openWishFromWall");
  const wishHang = $("#wishHang");

  /* ------------------------------------------------------------------ */
  /* 2. Wishes (localStorage)                                             */
  /* ------------------------------------------------------------------ */

  const STORAGE_KEY = "aurora-wish-tree-wishes-v1";
  const BASE_WISH_COUNT = 1286;
  const MAX_USER_WISHES = 30;

  const SEED_WISHES = [
    { id: "seed-1", name: "晚星", text: "愿家人平安喜乐，岁岁常相见。" },
    { id: "seed-2", name: "小鹿", text: "希望明年此时，我们仍然在一起。" },
    { id: "seed-3", name: "阿澈", text: "愿所有的努力，都在新一年开花结果。" },
    { id: "seed-4", name: "松果", text: "世界很大，愿你始终被温柔以待。" },
    { id: "seed-5", name: "南栀", text: "愿冬夜有灯，归途有雪，所念皆如愿。" },
    { id: "seed-6", name: "北岛", text: "希望每一个认真生活的人，都被生活温柔拥抱。" }
  ];

  function loadUserWishes() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((item) => item && typeof item.text === "string" && typeof item.name === "string")
        .slice(-MAX_USER_WISHES)
        .map((item) => ({
          id: String(item.id || "wish-" + Math.random().toString(36).slice(2)),
          name: String(item.name).slice(0, 12),
          text: String(item.text).slice(0, 60),
          created: Number(item.created) || Date.now()
        }));
    } catch (error) {
      return [];
    }
  }

  let userWishes = loadUserWishes();

  function saveUserWishes() {
    try {
      if (userWishes.length) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(userWishes));
      } else {
        window.localStorage.removeItem(STORAGE_KEY);
      }
    } catch (error) {
      /* Storage can be unavailable in private / file modes — the experience still works. */
    }
  }

  function getAllWishes() {
    const mine = userWishes
      .slice()
      .reverse()
      .map((wish) => ({ id: wish.id, name: wish.name, text: wish.text, mine: true }));
    const seeds = SEED_WISHES.map((wish) => ({ id: wish.id, name: wish.name, text: wish.text, mine: false }));
    return mine.concat(seeds);
  }

  function getTotalWishCount() {
    return BASE_WISH_COUNT + userWishes.length;
  }

  /* ------------------------------------------------------------------ */
  /* 3. Application state                                                 */
  /* ------------------------------------------------------------------ */

  const state = {
    ready: false,
    booted: false,
    reduced: Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches),
    time: 0,
    lastFrame: 0,
    width: window.innerWidth,
    height: window.innerHeight,
    stacked: false,
    compact: false,
    eco: false,
    soft: false,
    perfT0: 0,
    perfTicks: 0,
    lastPerfAt: 0,

    shapeTarget: 0,
    shapeValue: 0,

    lightLevel: 0.28,
    lightTarget: 0.28,
    waveAge: 999,
    waveStrength: 0,
    pulse: 0,
    igniteCount: 0,
    igniteLabelTimer: null,
    pendingBursts: [],

    azimuth: 0.28,
    azimuthTarget: 0.28,
    polar: 1.52,
    polarTarget: 1.52,
    radius: 18.8,
    radiusTarget: 18.8,
    orbitPauseUntil: 0,
    dragging: false,
    pointers: new Map(),
    drag: null,
    pinch: null,

    snowOn: true,
    musicOn: false,

    activeOverlay: null,
    previousFocus: null,
    overlayCloseTimer: null,
    focusTimer: null,

    toastTimer: null,
    tickerTimer: null,
    tickerSwapTimer: null,
    tickerIndex: 0
  };

  const SHAPE_NAMES = ["圣诞树", "心愿星", "爱心"];
  const SHAPE_MESSAGES = [
    "万千微光，重新汇成一棵圣诞树。",
    "心愿已汇成一颗星，悬在冬夜中央。",
    "一点点喜欢，汇成了一颗爱心。"
  ];

  /* ------------------------------------------------------------------ */
  /* 4. Toast, ticker, wish wall & modals                                 */
  /* ------------------------------------------------------------------ */

  function showToast(message, duration) {
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("is-visible");
    window.clearTimeout(state.toastTimer);
    state.toastTimer = window.setTimeout(() => {
      toast.classList.remove("is-visible");
    }, duration || 3000);
  }

  function setTickerWish(index, immediate) {
    const wishes = getAllWishes();
    if (!wishes.length) return;
    const safeIndex = ((index % wishes.length) + wishes.length) % wishes.length;
    const wish = wishes[safeIndex];

    const apply = () => {
      wishTickerText.textContent = "";
      const quote = document.createElement("span");
      quote.textContent = "“" + wish.text + "”";
      const name = document.createElement("em");
      name.className = "wish-ticker__name";
      name.textContent = "— " + wish.name;
      wishTickerText.appendChild(quote);
      wishTickerText.appendChild(name);
      wishTickerText.classList.remove("is-swapping");
    };

    window.clearTimeout(state.tickerSwapTimer);
    if (immediate) {
      apply();
    } else {
      wishTickerText.classList.add("is-swapping");
      state.tickerSwapTimer = window.setTimeout(apply, 280);
    }
  }

  function renderWishWall() {
    const wishes = getAllWishes();
    wishGrid.textContent = "";

    wishes.forEach((wish) => {
      const card = document.createElement("article");
      card.className = "wish-card" + (wish.mine ? " wish-card--mine" : "");

      const quote = createSvgIcon("i-quote", "wish-card__quote");
      const text = document.createElement("p");
      text.className = "wish-card__text";
      text.textContent = "“" + wish.text + "”";

      const meta = document.createElement("div");
      meta.className = "wish-card__meta";
      const author = document.createElement("span");
      author.textContent = "— " + wish.name;
      meta.appendChild(author);
      if (wish.mine) {
        const badge = document.createElement("span");
        badge.className = "wish-card__badge";
        badge.textContent = "我的心愿";
        meta.appendChild(badge);
      }

      card.appendChild(quote);
      card.appendChild(text);
      card.appendChild(meta);
      wishGrid.appendChild(card);
    });

    wishGrid.scrollTop = 0;
  }

  function updateWishUI() {
    const total = formatCount(getTotalWishCount());
    wishCount.textContent = total;
    wallCount.textContent = total;

    if (state.tickerIndex >= getAllWishes().length) state.tickerIndex = 0;
    setTickerWish(state.tickerIndex, true);
    renderWishWall();
    syncWishTags();
  }

  function addWish(text, name) {
    const wish = {
      id: "wish-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
      name: name || "一位旅人",
      text: text,
      created: Date.now()
    };
    userWishes.push(wish);
    if (userWishes.length > MAX_USER_WISHES) userWishes = userWishes.slice(-MAX_USER_WISHES);
    saveUserWishes();
    state.tickerIndex = 0;
    updateWishUI();
    return wish;
  }

  function updateWishCounter() {
    wishCounter.textContent = wishText.value.length + " / 60";
    if (wishText.value.trim()) wishError.textContent = "";
  }

  /* ------------------------------------------------------------------ */
  /* 3b. Wishing lanterns — wishes that hang visibly on the branches       */
  /* ------------------------------------------------------------------ */

  const WISH_TAG_MAX = 4;
  let wishTagWishes = [];
  let wishTagEls = [];
  const wishTagVector = typeof THREE !== "undefined" ? new THREE.Vector3() : null;

  function wishTagSlots() {
    if (state.compact) return [];
    if (state.stacked) return [{ t: 0.82, side: 0 }];
    if (state.width < 1180) return [{ t: 0.48, side: 1 }, { t: 0.68, side: 1 }];
    return [
      { t: 0.5, side: 1 },
      { t: 0.69, side: 1 },
      { t: 0.4, side: -1 },
      { t: 0.58, side: -1 }
    ];
  }

  function pickWishTagWishes() {
    const list = [];
    const limit = Math.min(WISH_TAG_MAX, wishTagSlots().length);
    for (let i = userWishes.length - 1; i >= 0 && list.length < limit; i--) {
      list.push({ id: userWishes[i].id, name: userWishes[i].name, text: userWishes[i].text, mine: true });
    }
    for (let i = 0; i < SEED_WISHES.length && list.length < limit; i++) {
      list.push({ id: SEED_WISHES[i].id, name: SEED_WISHES[i].name, text: SEED_WISHES[i].text, mine: false });
    }
    return list;
  }

  function wishTagAnchor(wish, index, out) {
    const slot = wishTagSlots()[index % wishTagSlots().length];
    const t = slot.t;
    // Stand just outside the silhouette on the camera's left or right flank.
    const angle = slot.side === 0
      ? state.azimuth + 0.22 * Math.sin(state.time * 0.21 + t * 7.0)
      : state.azimuth + slot.side * (Math.PI / 2 - 0.12);
    const r = treeRadius(t) * 1.04;
    out.set(Math.sin(angle) * r, TREE.BASE + t * TREE.H, Math.cos(angle) * r);
    return out;
  }

  function syncWishTags() {
    if (!wishHang) return;
    wishTagWishes = pickWishTagWishes();
    wishHang.textContent = "";
    wishTagEls = wishTagWishes.map((wish, index) => {
      const tag = document.createElement("button");
      tag.type = "button";
      const slot = wishTagSlots()[index % wishTagSlots().length] || { side: 0 };
      tag.className = "wish-tag " + (state.stacked ? "wish-tag--center" : (slot.side > 0 ? "wish-tag--right" : "wish-tag--left")) + (wish.mine ? " wish-tag--mine" : "");
      tag.setAttribute("aria-label", "枝头的心愿：" + wish.text);
      tag.title = wish.text + " — " + wish.name;
      const text = document.createElement("span");
      text.className = "wish-tag__text";
      const short = wish.text.length > 14 ? wish.text.slice(0, 14) + "…" : wish.text;
      text.textContent = "“" + short + "”";
      const name = document.createElement("span");
      name.className = "wish-tag__name";
      name.textContent = wish.name;
      tag.appendChild(text);
      tag.appendChild(name);
      tag.addEventListener("click", (event) => {
        event.stopPropagation();
        showToast("「" + wish.text + "」 — " + wish.name, 4200);
      });
      wishHang.appendChild(tag);
      return tag;
    });
  }

  function updateWishTags() {
    if (!wishHang || !camera || !wishTagVector) return;
    const show = Boolean(state.ready) && state.shapeValue < 0.12 && !state.activeOverlay;
    wishHang.classList.toggle("is-on", show);
    if (!show) {
      for (let i = 0; i < wishTagEls.length; i++) wishTagEls[i].classList.remove("is-on");
      return;
    }
    const w = state.width;
    const h = state.height;
    for (let i = 0; i < wishTagEls.length; i++) {
      const el = wishTagEls[i];
      wishTagAnchor(wishTagWishes[i], i, wishTagVector);
      wishTagVector.project(camera);
      const x = (wishTagVector.x * 0.5 + 0.5) * w;
      const y = (-wishTagVector.y * 0.5 + 0.5) * h;
      const inView = wishTagVector.z < 1 && x > 100 && x < w - 100 && y > 70 && y < h - 100;
      const visible = inView;
      el.classList.toggle("is-on", visible);
      if (visible) {
        el.style.left = x.toFixed(1) + "px";
        el.style.top = y.toFixed(1) + "px";
      }
    }
  }

  function getOverlay(name) {
    return name === "wish" ? wishOverlay : wallOverlay;
  }

  function openOverlay(name, options) {
    const opts = options || {};
    window.clearTimeout(state.overlayCloseTimer);
    window.clearTimeout(state.focusTimer);

    [wishOverlay, wallOverlay].forEach((overlay) => {
      if (overlay !== getOverlay(name)) {
        overlay.classList.remove("is-open");
        overlay.hidden = true;
      }
    });

    if (state.activeOverlay === null && !state.previousFocus) {
      state.previousFocus = document.activeElement && document.activeElement.focus ? document.activeElement : null;
    }

    state.activeOverlay = name;
    const overlay = getOverlay(name);
    if (name === "wall") {
      renderWishWall();
      wishGrid.scrollTop = 0;
    } else {
      wishError.textContent = "";
      updateWishCounter();
    }

    overlay.hidden = false;
    // Force a style flush so the transition plays from the closed state.
    void overlay.offsetWidth;
    overlay.classList.add("is-open");

    const focusTarget = opts.focus || (name === "wish" ? wishName : $(".modal__close", overlay));
    state.focusTimer = window.setTimeout(() => {
      if (state.activeOverlay !== name) return;
      if (focusTarget && focusTarget.focus) {
        try {
          focusTarget.focus({ preventScroll: true });
        } catch (error) {
          focusTarget.focus();
        }
      }
    }, 240);
  }

  function closeOverlay(name, immediate) {
    if (!state.activeOverlay) return;
    if (name && state.activeOverlay !== name) return;

    const closingName = state.activeOverlay;
    const overlay = getOverlay(closingName);
    overlay.classList.remove("is-open");
    state.activeOverlay = null;
    window.clearTimeout(state.focusTimer);
    window.clearTimeout(state.overlayCloseTimer);

    const finish = () => {
      if (state.activeOverlay !== null) return;
      [wishOverlay, wallOverlay].forEach((item) => {
        item.classList.remove("is-open");
        item.hidden = true;
      });
      const previous = state.previousFocus;
      state.previousFocus = null;
      if (previous && previous.isConnected && previous.focus) {
        try {
          previous.focus({ preventScroll: true });
        } catch (error) {
          previous.focus();
        }
      }
    };

    if (immediate) {
      finish();
    } else {
      state.overlayCloseTimer = window.setTimeout(finish, 320);
    }
  }

  function trapOverlayFocus(event) {
    if (!state.activeOverlay) return;
    const overlay = getOverlay(state.activeOverlay);
    const modal = $(".modal", overlay);
    if (!modal) return;
    const focusable = $$(
      'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
      modal
    ).filter((element) => element.offsetParent !== null && element.getAttribute("aria-hidden") !== "true");
    if (!focusable.length) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    if (event.shiftKey) {
      if (active === first || !modal.contains(active)) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last || !modal.contains(active)) {
      event.preventDefault();
      first.focus();
    }
  }

  function handleWishSubmit(event) {
    event.preventDefault();
    const text = wishText.value.replace(/\s+/g, " ").trim().slice(0, 60);
    if (!text) {
      wishError.textContent = "还没写下心愿呢，哪怕只是一句话。";
      wishText.focus();
      return;
    }

    const name = wishName.value.replace(/\s+/g, " ").trim().slice(0, 12) || "一位旅人";
    wishError.textContent = "";
    addWish(text, name);

    wishForm.reset();
    updateWishCounter();
    closeOverlay("wish");
    setShape(0, { silent: true });
    state.orbitPauseUntil = performance.now() + 900;
    ignite({ source: "wish", wish: true });
    showToast("心愿已挂上树梢，会成为今夜的一束光。", 3600);
  }

  function startTicker() {
    window.clearInterval(state.tickerTimer);
    state.tickerTimer = window.setInterval(() => {
      if (document.hidden || state.activeOverlay || state.reduced) return;
      state.tickerIndex += 1;
      setTickerWish(state.tickerIndex);
    }, 6800);
  }

  /* ------------------------------------------------------------------ */
  /* 5. Generated music box (Web Audio, no audio files)                   */
  /* ------------------------------------------------------------------ */

  const audio = (function () {
    const SPB = 0.27; // seconds per eighth note
    const STEPS_PER_BAR = 6;
    const BAR_COUNT = 8;
    const TOTAL_STEPS = STEPS_PER_BAR * BAR_COUNT;
    const MUSIC_GAIN = 0.74;

    const CHORDS = [
      [48, 55, 60, 64],
      [45, 52, 57, 60],
      [41, 48, 53, 57],
      [43, 50, 55, 59],
      [48, 55, 60, 64],
      [45, 52, 57, 60],
      [41, 48, 53, 57],
      [43, 50, 55, 59]
    ];

    const ARPS = [
      [60, 67, 72, 76, 72, 67],
      [57, 64, 69, 72, 69, 64],
      [53, 60, 65, 69, 65, 60],
      [55, 62, 67, 71, 67, 62],
      [60, 67, 72, 76, 72, 67],
      [57, 64, 69, 72, 69, 64],
      [53, 60, 65, 69, 65, 60],
      [55, 62, 67, 71, 74, 67]
    ];

    // Original music-box lullaby in C major. [beat in bar, midi, beats, velocity]
    const MELODY = [
      [[0, 76, 1, 0.68], [1, 79, 1, 0.66], [2, 84, 2, 0.82], [4, 83, 1, 0.66], [5, 79, 1, 0.66]],
      [[0, 81, 1, 0.72], [1, 84, 1, 0.7], [2, 88, 2, 0.82], [4, 86, 1, 0.7], [5, 84, 1, 0.68]],
      [[0, 81, 1, 0.72], [1, 84, 1, 0.7], [2, 89, 2, 0.85], [4, 88, 1, 0.7], [5, 84, 1, 0.68]],
      [[0, 86, 1, 0.76], [1, 83, 1, 0.7], [2, 86, 2, 0.82], [4, 79, 2, 0.76]],
      [[0, 76, 1, 0.68], [1, 79, 1, 0.66], [2, 84, 2, 0.82], [4, 88, 1, 0.72], [5, 86, 1, 0.7]],
      [[0, 84, 1, 0.76], [1, 81, 1, 0.72], [2, 76, 2, 0.8], [4, 81, 1, 0.7], [5, 83, 1, 0.7]],
      [[0, 84, 1, 0.76], [1, 81, 1, 0.72], [2, 77, 2, 0.8], [4, 81, 1, 0.7], [5, 84, 1, 0.72]],
      [[0, 86, 1, 0.78], [1, 83, 1, 0.72], [2, 79, 2, 0.82], [4, 84, 2, 0.8]]
    ];

    let ctx = null;
    let master = null;
    let musicBus = null;
    let sfxBus = null;
    let convolver = null;
    let playing = false;
    let timer = null;
    let nextStepTime = 0;
    let stepIndex = 0;
    let suspendTimer = null;

    function midiToHz(midi) {
      return 440 * Math.pow(2, (midi - 69) / 12);
    }

    function ensureContext() {
      if (ctx) return ctx;
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) throw new Error("Web Audio API is not available");

      ctx = new AudioCtor();
      master = ctx.createGain();
      master.gain.value = 0.9;
      master.connect(ctx.destination);

      // A small hand-built hall impulse: noise with an exponential tail.
      const irLength = Math.floor(ctx.sampleRate * 2.8);
      const impulse = ctx.createBuffer(2, irLength, ctx.sampleRate);
      for (let channel = 0; channel < 2; channel++) {
        const data = impulse.getChannelData(channel);
        for (let i = 0; i < irLength; i++) {
          const t = i / irLength;
          const fadeIn = Math.min(1, i / 180);
          data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.6) * fadeIn * 0.72;
        }
      }

      convolver = ctx.createConvolver();
      convolver.buffer = impulse;
      const wet = ctx.createGain();
      wet.gain.value = 0.34;
      convolver.connect(wet);
      wet.connect(master);

      const makeBus = () => {
        const input = ctx.createGain();
        const dry = ctx.createGain();
        dry.gain.value = 0.84;
        input.connect(dry);
        dry.connect(master);
        input.connect(convolver);
        return input;
      };

      musicBus = makeBus();
      musicBus.gain.value = 0;
      sfxBus = makeBus();
      return ctx;
    }

    function scheduleSuspend(delay) {
      window.clearTimeout(suspendTimer);
      suspendTimer = window.setTimeout(() => {
        if (!playing && ctx && ctx.state === "running") {
          ctx.suspend().catch(() => {});
        }
      }, delay || 1400);
    }

    function playBell(freq, when, amp, duration, pan, bus) {
      if (!ctx || !bus) return;
      const output = ctx.createGain();
      output.gain.value = amp;

      let lastNode = output;
      if (typeof ctx.createStereoPanner === "function") {
        const panner = ctx.createStereoPanner();
        panner.pan.value = clamp(pan || 0, -1, 1);
        output.connect(panner);
        lastNode = panner;
      }
      lastNode.connect(bus);

      const partials = [
        [1.0, 1.0, 1.0],
        [2.004, 0.27, 0.58],
        [4.06, 0.07, 0.3]
      ];

      partials.forEach((partial) => {
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq * partial[0], when);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, when);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, partial[1]), when + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, when + duration * partial[2]);
        osc.connect(gain);
        gain.connect(output);
        osc.start(when);
        osc.stop(when + duration * partial[2] + 0.08);
      });
    }

    function playPad(notes, when, duration) {
      if (!ctx || !musicBus) return;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(560, when);
      filter.Q.value = 0.35;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, when);
      env.gain.linearRampToValueAtTime(0.062, when + 1.25);
      env.gain.setValueAtTime(0.062, when + Math.max(1.3, duration - 0.8));
      env.gain.linearRampToValueAtTime(0.0001, when + duration + 1.5);
      env.connect(filter);
      filter.connect(musicBus);

      notes.forEach((midi, index) => {
        const osc = ctx.createOscillator();
        osc.type = index === 0 ? "sine" : "triangle";
        osc.frequency.value = midiToHz(midi);
        const gain = ctx.createGain();
        gain.gain.value = index === 0 ? 0.55 : 0.27;
        osc.connect(gain);
        gain.connect(env);
        osc.start(when);
        osc.stop(when + duration + 1.65);

        const shimmer = ctx.createOscillator();
        shimmer.type = "sine";
        shimmer.frequency.value = midiToHz(midi + 12);
        shimmer.detune.value = 3;
        const shimmerGain = ctx.createGain();
        shimmerGain.gain.value = 0.065;
        shimmer.connect(shimmerGain);
        shimmerGain.connect(env);
        shimmer.start(when);
        shimmer.stop(when + duration + 1.65);
      });
    }

    function scheduleStep() {
      if (!playing || !ctx) return;
      const horizon = ctx.currentTime + 1.05;
      let guard = 0;
      while (nextStepTime < horizon && guard < 16) {
        guard += 1;
        const stepInBar = stepIndex % STEPS_PER_BAR;
        const bar = Math.floor(stepIndex / STEPS_PER_BAR) % BAR_COUNT;

        if (stepInBar === 0) {
          playPad(CHORDS[bar], nextStepTime, SPB * STEPS_PER_BAR);
          MELODY[bar].forEach((note) => {
            const beat = note[0];
            const midi = note[1];
            const beats = note[2];
            const velocity = note[3];
            playBell(
              midiToHz(midi),
              nextStepTime + beat * SPB,
              0.132 * velocity,
              beats * SPB + 2.1,
              ((midi % 5) - 2) * 0.07,
              musicBus
            );
          });
        }

        const arpMidi = ARPS[bar][stepInBar];
        playBell(
          midiToHz(arpMidi),
          nextStepTime,
          stepInBar === 0 ? 0.057 : 0.041,
          2.35,
          stepInBar % 2 ? -0.2 : 0.2,
          musicBus
        );

        // A tiny glassy reply every two bars.
        if (bar % 2 === 1 && stepInBar === 3) {
          playBell(midiToHz(96), nextStepTime + SPB * 0.5, 0.022, 1.9, 0.35, musicBus);
        }

        nextStepTime += SPB;
        stepIndex = (stepIndex + 1) % TOTAL_STEPS;
      }
    }

    async function setMusic(on) {
      if (on) {
        ensureContext();
        if (ctx.state === "suspended") await ctx.resume();
        window.clearTimeout(suspendTimer);
        if (playing) return true;
        playing = true;
        const now = ctx.currentTime;
        musicBus.gain.cancelScheduledValues(now);
        musicBus.gain.setValueAtTime(0.0001, now);
        musicBus.gain.linearRampToValueAtTime(MUSIC_GAIN, now + 1.1);
        stepIndex = 0;
        nextStepTime = now + 0.18;
        scheduleStep();
        timer = window.setInterval(scheduleStep, 90);
        return true;
      }

      playing = false;
      window.clearInterval(timer);
      timer = null;
      if (ctx) {
        const now = ctx.currentTime;
        musicBus.gain.cancelScheduledValues(now);
        musicBus.gain.setValueAtTime(musicBus.gain.value, now);
        musicBus.gain.linearRampToValueAtTime(0.0001, now + 0.45);
        scheduleSuspend(1400);
      }
      return true;
    }

    function chime(kind) {
      try {
        const activation = navigator.userActivation;
        if (activation && !activation.isActive && (!ctx || ctx.state !== "running")) return;
        ensureContext();
        if (ctx.state === "suspended") ctx.resume().catch(() => {});
        window.clearTimeout(suspendTimer);
        if (!playing) scheduleSuspend(4600);
        if (ctx.state === "closed") return;

        const now = ctx.currentTime + 0.035;
        const sequences = {
          ignite: [84, 88, 91, 96],
          wish: [84, 88, 91, 96, 103, 98],
          shape: [79, 84, 88]
        };
        const seq = sequences[kind] || sequences.ignite;
        seq.forEach((midi, index) => {
          playBell(
            midiToHz(midi),
            now + index * (kind === "wish" ? 0.085 : 0.068),
            kind === "wish" ? 0.088 : 0.066,
            2.5,
            index % 2 ? 0.28 : -0.28,
            sfxBus
          );
        });
      } catch (error) {
        /* Audio is an enhancement; never let it break the scene. */
      }
    }

    return {
      setMusic: setMusic,
      chime: chime,
      isPlaying: () => playing,
      getState: () => ({ playing: playing, contextState: ctx ? ctx.state : "none" })
    };
  })();

  /* ------------------------------------------------------------------ */
  /* 6. Scene constants & shared uniforms                                 */
  /* ------------------------------------------------------------------ */

  const TREE = { H: 8.8, BASE: 0.32, R: 3.05, TIERS: 7 };
  const STAR_Y = TREE.BASE + TREE.H + 0.4;
  const SHAPE_CENTER = { x: 0, y: 5.05, z: 0 };
  const BASE_RADIUS = 18.8;

  const PAL_FOLIAGE = [
    [0x0c4b7a, 0.16, 0.95],
    [0x12649b, 0.25, 1.03],
    [0x2795c8, 0.22, 1.08],
    [0x7fd3f2, 0.15, 1.1],
    [0x08365c, 0.13, 0.9],
    [0xc9e8ff, 0.05, 1.06],
    [0x1c8fae, 0.04, 1.02]
  ];
  const PAL_GARLAND = [
    [0xffd27a, 0.36, 0.94],
    [0xffedc2, 0.2, 0.92],
    [0xffa94b, 0.15, 0.88],
    [0xbfe8ff, 0.19, 0.94],
    [0xffe6a6, 0.1, 0.9]
  ];
  const PAL_ORNAMENT = [
    [0xff4d5e, 0.26, 1.0],
    [0xc71d3f, 0.17, 0.95],
    [0xffc266, 0.22, 1.0],
    [0xff9c72, 0.11, 0.96],
    [0xffe8d4, 0.12, 1.0],
    [0xe8c890, 0.07, 0.98],
    [0xb27bff, 0.05, 1.0]
  ];
  const PAL_TRUNK = [
    [0x5a3a22, 0.6, 0.72],
    [0x84552e, 0.4, 0.8]
  ];
  const PAL_GROUND = [
    [0xffd584, 0.38, 0.98],
    [0x93d6ff, 0.3, 0.94],
    [0xffe9b5, 0.2, 1.04],
    [0xe9b460, 0.12, 0.82]
  ];
  const PAL_STAR = [
    [0xffe8b0, 0.32, 1.1],
    [0xffd078, 0.26, 1.1],
    [0xfff6df, 0.2, 1.15],
    [0xffb94d, 0.11, 1.02],
    [0xbfe4ff, 0.06, 1.0],
    [0xe6b16b, 0.05, 0.96]
  ];
  const PAL_HEART = [
    [0xff5869, 0.26, 1.1],
    [0xff7783, 0.2, 1.1],
    [0xf03a55, 0.18, 1.06],
    [0xffc86d, 0.15, 1.1],
    [0xfff0d6, 0.12, 1.12],
    [0xa6224a, 0.09, 0.86]
  ];
  const PAL_SKY = [
    [0xf0f4ff, 0.42, 0.88],
    [0xaad4ff, 0.3, 0.82],
    [0xffd395, 0.12, 0.72],
    [0xcab8ff, 0.16, 0.76]
  ];
  const PAL_SNOW = [
    [0xffffff, 0.56, 1.0],
    [0xcfe6ff, 0.3, 1.0],
    [0xfff0cf, 0.14, 1.0]
  ];
  const PAL_FX = [
    [0xffdc92, 0.3, 1.16],
    [0xfff3d8, 0.24, 1.2],
    [0xffbd62, 0.18, 1.12],
    [0x8fd9ff, 0.13, 1.08],
    [0xff6a6a, 0.09, 1.12],
    [0xc2f6ff, 0.06, 1.08]
  ];
  const PAL_FX_WISH = [
    [0xffe0a1, 0.3, 1.2],
    [0xfff6e5, 0.24, 1.24],
    [0xff8c98, 0.2, 1.15],
    [0xffbf6d, 0.16, 1.15],
    [0xffd3dc, 0.1, 1.16]
  ];

  /* ------------------------------------------------------------------ */
  /* 7. Three.js globals                                                  */
  /* ------------------------------------------------------------------ */

  let renderer = null;
  let scene = null;
  let camera = null;

  let mainPoints = null;
  let mainMat = null;
  let reflectPoints = null;
  let reflectMat = null;
  let floorMesh = null;
  let floorMat = null;
  let skyGroup = null;
  let snowPoints = null;
  let snowMat = null;
  let motesPoints = null;
  let motesMat = null;
  let burstPoints = null;
  let burstMat = null;
  let burstGeo = null;
  let treeExtras = null;
  let starSprite = null;
  let starGlow = null;
  let starMat = null;
  let starGlowMat = null;
  let giftMaterials = [];

  let starSampler = null;
  let heartSampler = null;

  const BURST_POOL = 3200;
  const burstState = {
    cursor: 0,
    dirty: false,
    birth: null,
    life: null,
    size: null,
    seed: null,
    color: null,
    velocity: null
  };

  const cameraTarget = typeof THREE !== "undefined" ? new THREE.Vector3(SHAPE_CENTER.x, SHAPE_CENTER.y, SHAPE_CENTER.z) : null;
  const viewport = { w: window.innerWidth, h: window.innerHeight, pixelRatio: 1, viewScale: 1, stacked: false, compact: false };

  /* ------------------------------------------------------------------ */
  /* 8. Tree / star / heart sampling                                      */
  /* ------------------------------------------------------------------ */

  function treeRadius(t) {
    const tt = clamp(t, 0, 1);
    const tierPos = tt * TREE.TIERS;
    const local = tierPos - Math.floor(tierPos);
    const base = Math.pow(Math.max(0, 1 - tt), 0.96);
    const taper = 1 - 0.23 * Math.pow(local, 1.35);
    return TREE.R * base * taper;
  }

  function treePoint(t, theta, radialFraction) {
    const fraction = radialFraction === undefined ? 1 : radialFraction;
    const radius = treeRadius(t);
    const lobe = 0.89 + 0.11 * Math.cos(theta * 7 + Math.sin(t * 16 + 0.6) * 1.25);
    const r = radius * fraction * lobe;
    const y =
      TREE.BASE +
      t * TREE.H +
      Math.sin(theta * 4 + t * 21 + 0.4) * 0.035 +
      Math.cos(theta * 9 - t * 12) * 0.02;
    return [Math.cos(theta) * r, y, Math.sin(theta) * r];
  }

  function buildStarSampler() {
    const outer = 3.38;
    const inner = 1.46;
    const centerY = 5.05;
    const vertices = [];
    for (let k = 0; k < 10; k++) {
      const angle = Math.PI / 2 + (k * Math.PI) / 5;
      const radius = k % 2 === 0 ? outer : inner;
      vertices.push([Math.cos(angle) * radius, Math.sin(angle) * radius]);
    }

    const triangles = [];
    let totalArea = 0;
    for (let k = 0; k < 10; k++) {
      const a = vertices[k];
      const b = vertices[(k + 1) % 10];
      const area = Math.abs(a[0] * b[1] - a[1] * b[0]) * 0.5;
      totalArea += area;
      triangles.push({ a: a, b: b, cumulative: totalArea });
    }

    function sample(rand) {
      const pick = rand() * totalArea;
      let triangle = triangles[triangles.length - 1];
      for (let k = 0; k < triangles.length; k++) {
        if (triangles[k].cumulative >= pick) {
          triangle = triangles[k];
          break;
        }
      }

      let u = rand();
      let v = rand();
      if (u + v > 1) {
        u = 1 - u;
        v = 1 - v;
      }
      const x = triangle.a[0] * u + triangle.b[0] * v;
      const y = triangle.a[1] * u + triangle.b[1] * v;
      const rr = Math.sqrt(x * x + y * y);
      const thickness = 0.58 * (1 - Math.min(1, rr / outer) * 0.36);
      const z = (rand() * 2 - 1) * thickness;

      return [x, centerY + y, z];
    }

    return { sample: sample, centerY: centerY, radius: outer };
  }

  function buildHeartSampler() {
    const centerY = 5.05;
    const scale = 0.198;
    const rawOffsetY = 2.54;
    const polygon = [];
    const polygonCount = 128;
    for (let i = 0; i < polygonCount; i++) {
      const t = (i / polygonCount) * TAU;
      const sinT = Math.sin(t);
      const x = 16 * sinT * sinT * sinT;
      const y =
        13 * Math.cos(t) -
        5 * Math.cos(2 * t) -
        2 * Math.cos(3 * t) -
        Math.cos(4 * t) +
        rawOffsetY;
      polygon.push([x * scale, y * scale]);
    }

    const halfWidth = 3.24;
    const halfHeight = 2.94;

    function inside(x, y) {
      let isInside = false;
      for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const xi = polygon[i][0];
        const yi = polygon[i][1];
        const xj = polygon[j][0];
        const yj = polygon[j][1];
        const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
        if (intersect) isInside = !isInside;
      }
      return isInside;
    }

    function sample(rand) {
      let x = 0;
      let y = 0;
      let found = false;
      for (let attempt = 0; attempt < 80; attempt++) {
        x = (rand() * 2 - 1) * halfWidth;
        y = (rand() * 2 - 1) * halfHeight;
        if (inside(x, y)) {
          found = true;
          break;
        }
      }
      if (!found) {
        x = 0;
        y = 0.4;
      }
      const nx = x / halfWidth;
      const ny = y / halfHeight;
      const radial = Math.min(1, Math.sqrt(nx * nx + ny * ny));
      const thickness = 0.56 * (1 - radial * 0.4);
      const z = (rand() * 2 - 1) * thickness + Math.sin(x * 1.8 + y * 1.1) * 0.07;
      return [x, centerY + y, z];
    }

    return { sample: sample, centerY: centerY, halfWidth: halfWidth, halfHeight: halfHeight };
  }

  /* ------------------------------------------------------------------ */
  /* 9. Shaders                                                           */
  /* ------------------------------------------------------------------ */

  const MAIN_VERT = [
    "uniform float uTime;",
    "uniform float uMorph;",
    "uniform float uPixelRatio;",
    "uniform float uViewScale;",
    "uniform float uWavePos;",
    "uniform float uWaveStrength;",
    "uniform float uLightLevel;",
    "uniform float uYaw;",
    "uniform float uMirror;",
    "uniform float uMirrorVis;",
    "attribute vec3 aTree;",
    "attribute vec3 aStar;",
    "attribute vec3 aHeart;",
    "attribute vec3 aColorTree;",
    "attribute vec3 aColorAlt;",
    "attribute vec3 aColorHeart;",
    "attribute float aSizeTree;",
    "attribute float aSizeAlt;",
    "attribute float aPhase;",
    "attribute float aTwinkle;",
    "attribute float aKind;",
    "attribute float aRand;",
    "attribute float aSpark;",
    "varying vec3 vColor;",
    "varying float vGlow;",
    "varying float vKind;",
    "varying float vSpark;",
    "varying float vFade;",
    "",
    "float easeInOutCubic(float x) {",
    "  return x < 0.5 ? 4.0 * x * x * x : 1.0 - pow(-2.0 * x + 2.0, 3.0) * 0.5;",
    "}",
    "",
    "vec3 rotateY(vec3 p, float a) {",
    "  float c = cos(a);",
    "  float s = sin(a);",
    "  return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);",
    "}",
    "",
    "void main() {",
    "  float total = clamp(uMorph, 0.0, 2.0);",
    "  float tStar = clamp(total, 0.0, 1.0);",
    "  float tHeart = clamp(total - 1.0, 0.0, 1.0);",
    "  float eStar = easeInOutCubic(tStar);",
    "  float eHeart = easeInOutCubic(tHeart);",
    "",
    "  // The lucent shapes gently turn to face the viewer; the tree keeps its own 3D space.",
    "  float facing = uYaw + sin(uTime * 0.3 + total * 1.4) * 0.13;",
    "  vec3 starRot = rotateY(aStar, facing);",
    "  vec3 heartRot = rotateY(aHeart, facing);",
    "  vec3 pos = mix(aTree, starRot, eStar);",
    "  pos = mix(pos, heartRot, eHeart);",
    "",
    "  // Swirling, blooming flight path between forms.",
    "  float arc = sin(3.14159265 * tStar) * (1.0 - tHeart) + sin(3.14159265 * tHeart);",
    "  if (arc > 0.0001) {",
    "    float angle = aRand * 6.2831853;",
    "    vec3 dir = normalize(vec3(cos(angle), 0.45 + 0.4 * sin(aRand * 19.0), sin(angle)));",
    "    pos += dir * arc * (0.55 + fract(aRand * 23.7) * 1.5);",
    "    pos = rotateY(pos, arc * (aRand - 0.5) * 2.4);",
    "  }",
    "",
    "  // A quiet living breath in tree form.",
    "  float treeK = 1.0 - eStar;",
    "  pos.x += sin(uTime * 0.55 + aPhase * 6.283 + pos.y * 0.55) * 0.018 * treeK;",
    "  pos.z += cos(uTime * 0.5 + aPhase * 5.1 + pos.y * 0.45) * 0.014 * treeK;",
    "  float shapeK = max(eStar, eHeart);",
    "  float shapeDepth = smoothstep(-0.55, 0.55, mix(starRot.z, heartRot.z, eHeart));",
    "  pos.y += sin(uTime * 0.75 + aPhase * 6.283) * 0.035 * shapeK;",
    "",
    "  float tw = 0.76 + 0.24 * sin(uTime * aTwinkle + aPhase * 6.2831853);",
    "  float wave = uWaveStrength * exp(-pow((pos.y - uWavePos) * 1.1, 2.0));",
    "  float lum = (0.76 + 0.36 * uLightLevel) * tw + wave * (1.4 + 0.6 * aSpark);",
    "  lum *= mix(1.0, 1.34 + 0.16 * eHeart + 0.06 * eStar * (1.0 - eHeart), max(eStar, eHeart));",
    "  lum *= mix(1.0, 0.82 + 0.42 * shapeDepth, shapeK);",
    "",
    "  vec3 col = mix(aColorTree, aColorAlt, smoothstep(0.0, 0.55, total));",
    "  col = mix(col, aColorHeart, smoothstep(0.92, 1.5, total));",
    "  float sizeMix = smoothstep(0.0, 0.7, total);",
    "  float size = mix(aSizeTree, aSizeAlt, sizeMix);",
    "  size *= 0.87 + 0.2 * tw + wave * 0.32;",
    "",
    "  float vfade = 1.0;",
    "  // The still frozen lake mirrors the tree, softly rippled and dimmed with depth.",
    "  if (uMirror > 0.5) {",
    "    pos.y = -pos.y;",
    "    float rd = max(0.0, -pos.y);",
    "    float rf = smoothstep(0.05, 0.42, rd) * (1.0 - smoothstep(1.9, 4.2, rd));",
    "    pos.x += sin(uTime * 0.85 + pos.y * 1.7 + pos.z * 0.45) * (0.035 + rd * 0.022);",
    "    pos.z += cos(uTime * 0.65 + pos.y * 1.1) * 0.035;",
    "    float mf = rf * (1.0 - eStar) * 0.46 * uMirrorVis;",
    "    lum *= mf;",
    "    vfade = mf;",
    "    size *= 0.95;",
    "  }",
    "",
    "  vec4 mv = modelViewMatrix * vec4(pos, 1.0);",
    "  gl_Position = projectionMatrix * mv;",
    "  float pointScale = uPixelRatio * uViewScale * 122.0 / max(1.0, -mv.z);",
    "  gl_PointSize = clamp(size * pointScale, 1.0, 64.0);",
    "",
    "  vColor = col;",
    "  vGlow = max(0.0, lum);",
    "  vKind = aKind;",
    "  vSpark = aSpark;",
    "  vFade = vfade;",
    "}"
  ].join("\n");

  const MAIN_FRAG = [
    "precision highp float;",
    "varying vec3 vColor;",
    "varying float vGlow;",
    "varying float vKind;",
    "varying float vSpark;",
    "varying float vFade;",
    "",
    "void main() {",
    "  vec2 uv = gl_PointCoord - 0.5;",
    "  float r = length(uv);",
    "  if (r > 0.5) discard;",
    "",
    "  if (vKind > 1.5 && vKind < 2.5) {",
    "    // Glass bauble: a small lit sphere nested inside a soft halo.",
    "    float qr = r / 0.265;",
    "    float core = 1.0 - smoothstep(0.9, 1.0, qr);",
    "    float z = sqrt(max(0.0, 1.0 - qr * qr));",
    "    vec3 n = normalize(vec3(uv.x / 0.265, -(uv.y / 0.265), z + 0.0001));",
    "    vec3 lightDir = normalize(vec3(-0.45, 0.62, 0.64));",
    "    float diff = max(dot(n, lightDir), 0.0);",
    "    float spec = pow(max(dot(reflect(-lightDir, n), vec3(0.0, 0.0, 1.0)), 0.0), 28.0);",
    "    float fres = pow(1.0 - z, 2.6);",
    "    vec3 orb = vColor * (0.28 + 0.76 * diff) + vec3(1.0, 0.94, 0.8) * spec * 0.85 + vColor * fres * 0.28;",
    "    float halo = pow(max(0.0, 1.0 - r * 1.85), 3.0);",
    "    vec3 col = mix(vColor * 0.82, orb, core) * mix(0.9, 1.06, clamp(vGlow, 0.0, 1.6));",
    "    float alpha = core * 0.94 + halo * (0.2 + 0.08 * vGlow);",
    "    gl_FragColor = vec4(col * alpha * vFade, 1.0);",
    "    return;",
    "  }",
    "",
    "  float core = exp(-r * r * 48.0);",
    "  float halo = pow(max(0.0, 1.0 - r * 2.0), 3.0);",
    "  float glow = core * 0.72 + halo * 0.38;",
    "  if (vSpark > 0.5) {",
    "    float cx = exp(-abs(uv.x) * 150.0 - abs(uv.y) * 16.0);",
    "    float cy = exp(-abs(uv.y) * 150.0 - abs(uv.x) * 16.0);",
    "    float d1 = exp(-abs(uv.x - uv.y) * 95.0 - abs(uv.x + uv.y) * 18.0);",
    "    float d2 = exp(-abs(uv.x + uv.y) * 95.0 - abs(uv.x - uv.y) * 18.0);",
    "    glow += (cx + cy) * 0.42 + (d1 + d2) * 0.12;",
    "  }",
    "  float alpha = clamp(glow * vGlow, 0.0, 2.4);",
    "  gl_FragColor = vec4(vColor * alpha, 1.0);",
    "}"
  ].join("\n");

  const FLOOR_VERT = [
    "varying vec2 vUv;",
    "void main() {",
    "  vUv = uv;",
    "  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);",
    "}"
  ].join("\n");

  const FLOOR_FRAG = [
    "precision highp float;",
    "uniform float uTime;",
    "uniform float uWaveAge;",
    "uniform float uWaveStrength;",
    "varying vec2 vUv;",
    "",
    "float hash21(vec2 p) {",
    "  p = fract(p * vec2(123.34, 456.21));",
    "  p += dot(p, p + 45.32);",
    "  return fract(p.x * p.y);",
    "}",
    "",
    "float noise2(vec2 p) {",
    "  vec2 i = floor(p);",
    "  vec2 f = fract(p);",
    "  f = f * f * (3.0 - 2.0 * f);",
    "  float a = hash21(i);",
    "  float b = hash21(i + vec2(1.0, 0.0));",
    "  float c = hash21(i + vec2(0.0, 1.0));",
    "  float d = hash21(i + vec2(1.0, 1.0));",
    "  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);",
    "}",
    "",
    "void main() {",
    "  vec2 p = vUv * 2.0 - 1.0;",
    "  float dn = clamp(length(p), 0.0, 1.0);",
    "  float d = dn * 6.9;",
    "  float ang = atan(p.y, p.x);",
    "  float pool = exp(-d * d * 0.155);",
    "  float n = noise2(vec2(ang * 3.0 + uTime * 0.022, d * 0.75 - uTime * 0.05));",
    "  float ice = noise2(p * vec2(5.5, 3.5) + vec2(0.0, uTime * 0.018));",
    "",
    "  vec3 col = vec3(0.010, 0.028, 0.052);",
    "  col += vec3(0.04, 0.16, 0.30) * pool * (0.72 + 0.28 * n);",
    "  col += vec3(0.28, 0.185, 0.085) * exp(-d * d * 1.65) * 0.85;",
    "",
    "  float ripples = sin(d * 10.5 - uTime * 0.5 + n * 2.4 + ice * 1.2);",
    "  ripples = smoothstep(0.88, 1.0, ripples);",
    "  col += vec3(0.34, 0.60, 0.82) * ripples * pool * 0.3;",
    "",
    "  float rings = sin(d * 4.6 + n * 1.3 - uTime * 0.16) * 0.5 + 0.5;",
    "  rings = smoothstep(0.9, 1.0, rings);",
    "  col += vec3(0.24, 0.36, 0.54) * rings * exp(-d * 0.35) * 0.2;",
    "",
    "  vec2 cell = floor((p + 0.001) * vec2(56.0, 46.0));",
    "  float h = hash21(cell);",
    "  float glint = step(0.985, h) * (0.5 + 0.5 * sin(uTime * 1.4 + h * 90.0));",
    "  col += vec3(0.66, 0.80, 0.94) * glint * pool * 0.45;",
    "",
    "  // Light rings spreading across the ice after the tree is lit.",
    "  float wr = d - uWaveAge * 2.8;",
    "  float waveActive = step(0.0, uWaveAge) * uWaveStrength;",
    "  float wring = exp(-wr * wr * 7.0) * waveActive;",
    "  col += vec3(0.68, 0.49, 0.25) * wring * 0.42;",
    "  col += vec3(0.30, 0.54, 0.84) * exp(-wr * wr * 1.3) * waveActive * 0.11;",
    "",
    "  float alpha = smoothstep(1.0, 0.73, dn) * 0.98;",
    "  gl_FragColor = vec4(col, alpha);",
    "}"
  ].join("\n");

  const SNOW_VERT = [
    "uniform float uTime;",
    "uniform float uPixelRatio;",
    "uniform float uViewScale;",
    "attribute float aPhase;",
    "attribute float aSpeed;",
    "attribute float aSize;",
    "attribute float aDrift;",
    "varying float vAlpha;",
    "void main() {",
    "  vec3 p = position;",
    "  float fall = mod(p.y - uTime * aSpeed, 22.0);",
    "  p.y = fall - 1.0;",
    "  p.x += sin(uTime * 0.32 * aSpeed + aPhase + p.y * 0.22) * aDrift + sin(uTime * 0.11 + aPhase * 0.5) * 0.8;",
    "  p.z += cos(uTime * 0.26 + aPhase * 1.3) * aDrift * 0.6;",
    "  vec4 mv = modelViewMatrix * vec4(p, 1.0);",
    "  gl_Position = projectionMatrix * mv;",
    "  float tw = 0.72 + 0.28 * sin(uTime * 1.3 + aPhase * 3.0);",
    "  gl_PointSize = clamp(aSize * uPixelRatio * uViewScale * 95.0 / max(1.0, -mv.z), 1.0, 30.0);",
    "  vAlpha = tw * smoothstep(-1.0, 1.5, p.y) * smoothstep(21.0, 16.0, p.y);",
    "}"
  ].join("\n");

  const SNOW_FRAG = [
    "precision highp float;",
    "varying float vAlpha;",
    "void main() {",
    "  vec2 uv = gl_PointCoord - 0.5;",
    "  float r = length(uv);",
    "  if (r > 0.5) discard;",
    "  float core = exp(-r * r * 26.0);",
    "  float halo = pow(max(0.0, 1.0 - r * 2.0), 2.6);",
    "  float g = core * 0.48 + halo * 0.46;",
    "  gl_FragColor = vec4(vec3(0.82, 0.93, 1.0) * g * vAlpha * 0.78, 1.0);",
    "}"
  ].join("\n");

  const MOTE_VERT = [
    "uniform float uTime;",
    "uniform float uPixelRatio;",
    "uniform float uViewScale;",
    "attribute vec3 aColor;",
    "attribute float aPhase;",
    "attribute float aSpeed;",
    "attribute float aSize;",
    "varying vec3 vColor;",
    "varying float vAlpha;",
    "void main() {",
    "  vec3 p = position;",
    "  p.x += sin(uTime * 0.3 * aSpeed + aPhase) * 0.42;",
    "  p.y += sin(uTime * 0.24 * aSpeed + aPhase * 1.7) * 0.38;",
    "  p.z += cos(uTime * 0.27 * aSpeed + aPhase * 1.3) * 0.42;",
    "  vec4 mv = modelViewMatrix * vec4(p, 1.0);",
    "  gl_Position = projectionMatrix * mv;",
    "  float tw = 0.5 + 0.5 * sin(uTime * 0.9 * aSpeed + aPhase * 3.1);",
    "  gl_PointSize = clamp(aSize * uPixelRatio * uViewScale * 105.0 / max(1.0, -mv.z), 1.5, 18.0);",
    "  vColor = aColor;",
    "  vAlpha = 0.28 + 0.46 * tw;",
    "}"
  ].join("\n");

  const MOTE_FRAG = [
    "precision highp float;",
    "varying vec3 vColor;",
    "varying float vAlpha;",
    "void main() {",
    "  vec2 uv = gl_PointCoord - 0.5;",
    "  float r = length(uv);",
    "  if (r > 0.5) discard;",
    "  float core = exp(-r * r * 36.0);",
    "  float halo = pow(max(0.0, 1.0 - r * 2.0), 3.0);",
    "  float g = core * 0.62 + halo * 0.38;",
    "  gl_FragColor = vec4(vColor * g * vAlpha, 1.0);",
    "}"
  ].join("\n");

  const BURST_VERT = [
    "uniform float uTime;",
    "uniform float uPixelRatio;",
    "uniform float uViewScale;",
    "attribute vec3 aVelocity;",
    "attribute vec3 aColor;",
    "attribute float aBirth;",
    "attribute float aLife;",
    "attribute float aSize;",
    "attribute float aSeed;",
    "varying vec3 vColor;",
    "varying float vFade;",
    "varying float vSeed;",
    "void main() {",
    "  float age = uTime - aBirth;",
    "  if (age < 0.0 || age > aLife) {",
    "    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);",
    "    gl_PointSize = 0.0;",
    "    vColor = vec3(0.0);",
    "    vFade = 0.0;",
    "    vSeed = 0.0;",
    "    return;",
    "  }",
    "  float k = (1.0 - exp(-age * 1.5)) / 1.5;",
    "  vec3 p = position + aVelocity * k;",
    "  p.y -= 0.26 * age * age;",
    "  p.x += sin(age * 2.3 + aSeed * 17.0) * 0.16 * age;",
    "  p.z += cos(age * 2.0 + aSeed * 11.0) * 0.16 * age;",
    "  float life = clamp(age / aLife, 0.0, 1.0);",
    "  vec4 mv = modelViewMatrix * vec4(p, 1.0);",
    "  gl_Position = projectionMatrix * mv;",
    "  gl_PointSize = clamp(aSize * uPixelRatio * uViewScale * 118.0 / max(1.0, -mv.z) * (1.0 - life * 0.55), 1.0, 48.0);",
    "  vFade = pow(1.0 - life, 1.5) * smoothstep(0.0, 0.08, age);",
    "  vColor = aColor;",
    "  vSeed = aSeed;",
    "}"
  ].join("\n");

  const BURST_FRAG = [
    "precision highp float;",
    "varying vec3 vColor;",
    "varying float vFade;",
    "varying float vSeed;",
    "void main() {",
    "  vec2 uv = gl_PointCoord - 0.5;",
    "  float r = length(uv);",
    "  if (r > 0.5) discard;",
    "  float core = exp(-r * r * 40.0);",
    "  float halo = pow(max(0.0, 1.0 - r * 2.0), 3.0);",
    "  float glow = core * 0.85 + halo * 0.36;",
    "  float c1 = exp(-abs(uv.x) * 150.0 - abs(uv.y) * 24.0);",
    "  float c2 = exp(-abs(uv.y) * 150.0 - abs(uv.x) * 24.0);",
    "  glow += (c1 + c2) * mix(0.08, 0.42, step(0.55, vSeed));",
    "  gl_FragColor = vec4(vColor * vFade * glow, 1.0);",
    "}"
  ].join("\n");

  /* ------------------------------------------------------------------ */
  /* 10. WebGL setup                                                      */
  /* ------------------------------------------------------------------ */

  function setupRenderer() {
    renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      antialias: true,
      alpha: true,
      powerPreference: "high-performance"
    });
    renderer.setClearColor(0x000000, 0);
    renderer.autoClear = true;

    // Software WebGL (SwiftShader, llvmpipe, remote desktops) can draw this
    // many additive points only a few times per second. Switch such devices
    // to a lighter canvas immediately: 0.72× resolution, no reflected cloud,
    // no snow or dust. The tree, wishes, gifts and controls all stay live.
    try {
      const gl = renderer.getContext();
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || "");
      state.soft = /swiftshader|llvmpipe|softpipe|software|basic render|mesa offscreen/i.test(name);
    } catch (error) {
      state.soft = false;
    }
    if (state.soft) state.eco = true;

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(38, 1, 0.1, 240);
    camera.position.set(0, 5.99, 18.8);
    camera.lookAt(SHAPE_CENTER.x, SHAPE_CENTER.y, SHAPE_CENTER.z);

    const hemi = new THREE.HemisphereLight(0xa6c7ff, 0x06101e, 1.05);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight(0xffdfae, 1.55);
    keyLight.position.set(5, 11, 8);
    scene.add(keyLight);
    const warmLight = new THREE.PointLight(0xffb65e, 1.15, 25, 1.6);
    warmLight.position.set(0, 4.2, 2.6);
    scene.add(warmLight);
    const rimLight = new THREE.PointLight(0x5b9dff, 0.75, 24, 1.6);
    rimLight.position.set(-4, 3.5, -3);
    scene.add(rimLight);
  }

  function makeSoftDotTexture(size) {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d");
    const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.2, "rgba(255,255,255,0.86)");
    grad.addColorStop(0.5, "rgba(255,255,255,0.22)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    const texture = new THREE.CanvasTexture(c);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return texture;
  }

  function createSky() {
    const rand = mulberry32(918273);
    skyGroup = new THREE.Group();
    const positions = [];
    const colors = [];

    // A dome of far stars all around the scene, so orbiting always reveals a sky.
    for (let i = 0; i < 1050; i++) {
      const u = rand() * 2 - 1;
      const phi = rand() * TAU;
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      const radius = 44 + rand() * 44;
      const x = s * Math.cos(phi) * radius;
      let y = u * radius + 4.5;
      const z = s * Math.sin(phi) * radius;
      if (y < -8) y = -8 - rand() * 6;
      positions.push(x, y, z);
      const c = pickColor(PAL_SKY, rand);
      const b = 0.42 + rand() * 0.58;
      colors.push(c[0] * b, c[1] * b, c[2] * b);
    }

    // A drifting ribbon of star dust — far behind the tree, like a faint Milky Way.
    for (let i = 0; i < 520; i++) {
      const t = rand();
      const x = (t - 0.5) * 92 + (rand() - 0.5) * 9;
      const y = 17 + Math.sin(t * Math.PI) * 8 + x * 0.1 + (rand() - 0.5) * 9;
      const z = -40 - rand() * 34 + x * 0.22;
      positions.push(x, y, z);
      const c = pickColor(rand() < 0.62 ? PAL_SKY : PAL_FOLIAGE, rand);
      const b = 0.17 + rand() * 0.4;
      colors.push(c[0] * b, c[1] * b, c[2] * b);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.28,
      map: makeSoftDotTexture(64),
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true
    });

    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    points.renderOrder = -10;
    skyGroup.add(points);

    // Two quiet constellations, drawn as hair-thin starlight.
    const constellationMaterial = new THREE.LineBasicMaterial({
      color: 0x99bcc6,
      transparent: true,
      opacity: 0.1,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const constellationSets = [
      {
        offset: [12.5, 14.5, -39],
        scale: 2.25,
        points: [[0, 1.4], [0.7, 0.55], [1.9, 0.28], [2.45, -0.75], [3.8, -0.5], [4.4, 0.6], [3.3, 1.1]],
        links: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [1, 6], [6, 2]]
      },
      {
        offset: [-17, 17, -47],
        scale: 2.1,
        points: [[0, 0], [1.15, 0.8], [2.6, 0.35], [2.15, -0.9], [3.4, -1.55], [4.35, -0.35]],
        links: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [2, 5]]
      }
    ];

    constellationSets.forEach((set) => {
      const linePositions = [];
      set.links.forEach((link) => {
        const a = set.points[link[0]];
        const b = set.points[link[1]];
        linePositions.push(
          set.offset[0] + a[0] * set.scale,
          set.offset[1] + a[1] * set.scale,
          set.offset[2],
          set.offset[0] + b[0] * set.scale,
          set.offset[1] + b[1] * set.scale,
          set.offset[2]
        );
      });
      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(linePositions, 3));
      const lines = new THREE.LineSegments(lineGeo, constellationMaterial);
      lines.frustumCulled = false;
      lines.renderOrder = -9;
      skyGroup.add(lines);

      // Tiny bright nodes on the constellation points.
      const nodePositions = [];
      set.points.forEach((p) => {
        nodePositions.push(set.offset[0] + p[0] * set.scale, set.offset[1] + p[1] * set.scale, set.offset[2]);
      });
      const nodeGeo = new THREE.BufferGeometry();
      nodeGeo.setAttribute("position", new THREE.Float32BufferAttribute(nodePositions, 3));
      const nodes = new THREE.Points(nodeGeo, new THREE.PointsMaterial({
        size: 0.88,
        map: makeSoftDotTexture(48),
        color: 0xd4e7e9,
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true
      }));
      nodes.frustumCulled = false;
      nodes.renderOrder = -8;
      skyGroup.add(nodes);
    });

    scene.add(skyGroup);
  }

  /* ------------------------------------------------------------------ */
  /* 11. Main particle system                                             */
  /* ------------------------------------------------------------------ */

  function createTreeParticles() {
    starSampler = buildStarSampler();
    heartSampler = buildHeartSampler();

    const FOLIAGE = 30000;
    const GARLAND = 3300;
    const ORNAMENTS = 138;
    const TRUNK = 360;
    const GROUND = 1320;
    const TOTAL = FOLIAGE + GARLAND + ORNAMENTS + TRUNK + GROUND;

    const rand = mulberry32(20261225);
    const aTree = new Float32Array(TOTAL * 3);
    const aStar = new Float32Array(TOTAL * 3);
    const aHeart = new Float32Array(TOTAL * 3);
    const aColorTree = new Float32Array(TOTAL * 3);
    const aColorAlt = new Float32Array(TOTAL * 3);
    const aColorHeart = new Float32Array(TOTAL * 3);
    const aSizeTree = new Float32Array(TOTAL);
    const aSizeAlt = new Float32Array(TOTAL);
    const aPhase = new Float32Array(TOTAL);
    const aTwinkle = new Float32Array(TOTAL);
    const aKind = new Float32Array(TOTAL);
    const aRand = new Float32Array(TOTAL);
    const aSpark = new Float32Array(TOTAL);

    let index = 0;

    function addParticle(tree, colorTree, colorStar, colorHeart, sizeTree, sizeAlt, phase, twinkle, kind, spark) {
      const i3 = index * 3;
      const star = starSampler.sample(rand);
      const heart = heartSampler.sample(rand);

      aTree[i3] = tree[0];
      aTree[i3 + 1] = tree[1];
      aTree[i3 + 2] = tree[2];

      aStar[i3] = star[0];
      aStar[i3 + 1] = star[1];
      aStar[i3 + 2] = star[2];

      aHeart[i3] = heart[0];
      aHeart[i3 + 1] = heart[1];
      aHeart[i3 + 2] = heart[2];

      aColorTree[i3] = colorTree[0];
      aColorTree[i3 + 1] = colorTree[1];
      aColorTree[i3 + 2] = colorTree[2];

      aColorAlt[i3] = colorStar[0];
      aColorAlt[i3 + 1] = colorStar[1];
      aColorAlt[i3 + 2] = colorStar[2];

      aColorHeart[i3] = colorHeart[0];
      aColorHeart[i3 + 1] = colorHeart[1];
      aColorHeart[i3 + 2] = colorHeart[2];

      aSizeTree[index] = sizeTree;
      aSizeAlt[index] = sizeAlt;
      aPhase[index] = phase;
      aTwinkle[index] = twinkle;
      aKind[index] = kind;
      aRand[index] = rand();
      aSpark[index] = spark ? 1 : 0;
      index += 1;
    }

    function pickStarColor() {
      return pickColor(PAL_STAR, rand);
    }

    function pickHeartColor() {
      return pickColor(PAL_HEART, rand);
    }

    /* --- Foliage: layered boughs with a bright, powdery surface --- */
    for (let i = 0; i < FOLIAGE; i++) {
      const t = 1 - Math.sqrt(1 - rand());
      const theta = rand() * TAU;
      let rFrac = Math.pow(rand(), 0.34);
      // Encourage a soft outer shell while keeping a volumetric heart.
      if (rand() < 0.22) rFrac = 0.72 + rand() * 0.24;
      const p = treePoint(t, theta, rFrac);
      p[0] += (rand() - 0.5) * 0.09;
      p[1] += (rand() - 0.5) * 0.11;
      p[2] += (rand() - 0.5) * 0.09;

      let cTree = pickColor(PAL_FOLIAGE, rand);
      // The outermost tips catch a little frost.
      if (rFrac > 0.88 && rand() < 0.24) cTree = mixColor(cTree, [0.73, 0.97, 0.86], 0.42);
      if (rFrac < 0.5) cTree = [cTree[0] * 0.84, cTree[1] * 0.88, cTree[2] * 0.92];

      let spark = rand() < 0.1;
      let sizeTree = 0.42 + Math.pow(rand(), 1.65) * 0.5;
      if (spark) sizeTree = Math.max(sizeTree, 0.6 + rand() * 0.34);
      const sizeAlt = 0.32 + Math.pow(rand(), 1.5) * 0.46;
      const cStar = pickStarColor();
      const cHeart = pickHeartColor();

      addParticle(
        p,
        cTree,
        cStar,
        cHeart,
        sizeTree,
        sizeAlt,
        rand(),
        0.55 + rand() * 1.45 + (spark ? rand() * 0.8 : 0),
        0,
        spark
      );
    }

    /* --- Garland: five glowing ribbons spiralling up the tree --- */
    const garlandStrands = 5;
    const garlandTurns = 3.3;
    for (let i = 0; i < GARLAND; i++) {
      const strand = i % garlandStrands;
      const localIndex = Math.floor(i / garlandStrands);
      const localCount = GARLAND / garlandStrands;
      const u = (localIndex + rand()) / localCount;
      const t = 0.032 + u * 0.925;
      const theta = u * garlandTurns * TAU + (strand * TAU) / garlandStrands + 0.32;
      const p = treePoint(t, theta, 1.055);
      const radialScale = 1 + (rand() - 0.5) * 0.045;
      p[0] *= radialScale;
      p[2] *= radialScale;
      p[1] += (rand() - 0.5) * 0.055;

      const spark = rand() < 0.22;
      const sizeTree = (spark ? 0.95 : 0.58) + rand() * 0.38;
      const sizeAlt = 0.5 + rand() * 0.42;
      const cTree = pickColor(PAL_GARLAND, rand);
      addParticle(
        p,
        cTree,
        pickColor(PAL_STAR, rand),
        pickColor(PAL_HEART, rand),
        sizeTree,
        sizeAlt,
        rand(),
        1.1 + rand() * 2.0,
        1,
        spark
      );
    }

    /* --- Baubles: around 180 glass ornaments nested on the outer boughs --- */
    for (let i = 0; i < ORNAMENTS; i++) {
      const t = 0.065 + Math.pow(rand(), 0.86) * 0.8;
      const theta = rand() * TAU;
      const p = treePoint(t, theta, 1.01);
      p[0] *= 1 + (rand() - 0.5) * 0.025;
      p[2] *= 1 + (rand() - 0.5) * 0.025;
      p[1] += (rand() - 0.5) * 0.07;

      const sizeTree = 1.8 + Math.pow(rand(), 1.25) * 1.05;
      const sizeAlt = 0.98 + rand() * 0.46;
      const cTree = pickColor(PAL_ORNAMENT, rand);
      addParticle(
        p,
        cTree,
        pickColor(rand() < 0.55 ? PAL_STAR : PAL_FX, rand),
        pickColor(PAL_HEART, rand),
        sizeTree,
        sizeAlt,
        rand(),
        0.6 + rand() * 0.95,
        2,
        rand() < 0.22
      );
    }

    /* --- Trunk: a short cluster of warm brown particles under the skirt --- */
    for (let i = 0; i < TRUNK; i++) {
      const y = 0.035 + rand() * 0.44;
      const theta = rand() * TAU;
      const radius = 0.25 + rand() * 0.085;
      const p = [Math.cos(theta) * radius, y, Math.sin(theta) * radius];
      const cTree = pickColor(PAL_TRUNK, rand);
      addParticle(
        p,
        cTree,
        pickColor(PAL_STAR, rand),
        pickColor(PAL_HEART, rand),
        0.46 + rand() * 0.34,
        0.32 + rand() * 0.4,
        rand(),
        0.5 + rand() * 1.0,
        3,
        0
      );
    }

    /* --- Ground: a fairy ring and a scatter of ice glints --- */
    for (let i = 0; i < GROUND; i++) {
      let radius;
      let theta = rand() * TAU;
      let y = 0.042 + rand() * 0.02;
      if (i < 930) {
        radius = 4.17 + (rand() - 0.5) * 0.14;
      } else if (i < 1130) {
        radius = 5.62 + (rand() - 0.5) * 0.1;
      } else {
        radius = 2.0 + Math.sqrt(rand()) * 4.05;
      }
      const p = [Math.cos(theta) * radius, y, Math.sin(theta) * radius];
      const onRing = i < 1130;
      const spark = onRing ? rand() < 0.34 : rand() < 0.12;
      const cTree = pickColor(PAL_GROUND, rand);
      addParticle(
        p,
        cTree,
        pickColor(rand() < 0.75 ? PAL_STAR : PAL_FX, rand),
        pickColor(PAL_HEART, rand),
        (onRing ? 0.58 : 0.34) + rand() * (onRing ? 0.48 : 0.34) + (spark ? 0.2 : 0),
        0.32 + Math.pow(rand(), 1.4) * 0.42,
        rand(),
        1.0 + rand() * 1.9,
        4,
        spark
      );
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(aTree, 3));
    geometry.setAttribute("aTree", new THREE.BufferAttribute(aTree, 3));
    geometry.setAttribute("aStar", new THREE.BufferAttribute(aStar, 3));
    geometry.setAttribute("aHeart", new THREE.BufferAttribute(aHeart, 3));
    geometry.setAttribute("aColorTree", new THREE.BufferAttribute(aColorTree, 3));
    geometry.setAttribute("aColorAlt", new THREE.BufferAttribute(aColorAlt, 3));
    geometry.setAttribute("aColorHeart", new THREE.BufferAttribute(aColorHeart, 3));
    geometry.setAttribute("aSizeTree", new THREE.BufferAttribute(aSizeTree, 1));
    geometry.setAttribute("aSizeAlt", new THREE.BufferAttribute(aSizeAlt, 1));
    geometry.setAttribute("aPhase", new THREE.BufferAttribute(aPhase, 1));
    geometry.setAttribute("aTwinkle", new THREE.BufferAttribute(aTwinkle, 1));
    geometry.setAttribute("aKind", new THREE.BufferAttribute(aKind, 1));
    geometry.setAttribute("aRand", new THREE.BufferAttribute(aRand, 1));
    geometry.setAttribute("aSpark", new THREE.BufferAttribute(aSpark, 1));

    mainMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uMorph: { value: 0 },
        uPixelRatio: { value: 1 },
        uViewScale: { value: 1 },
        uWavePos: { value: -10 },
        uWaveStrength: { value: 0 },
        uLightLevel: { value: state.lightLevel },
        uYaw: { value: state.azimuth },
        uMirror: { value: 0 },
        uMirrorVis: { value: 1 }
      },
      vertexShader: MAIN_VERT,
      fragmentShader: MAIN_FRAG,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    mainPoints = new THREE.Points(geometry, mainMat);
    mainPoints.frustumCulled = false;
    mainPoints.renderOrder = 3;
    scene.add(mainPoints);

    // A mirrored twin of the cloud, drawn first on the frozen lake. It shares
    // the live uniforms with the main material and is hidden in stacked layouts.
    reflectMat = mainMat.clone();
    ["uTime", "uMorph", "uPixelRatio", "uViewScale", "uWavePos", "uWaveStrength", "uLightLevel", "uYaw", "uMirrorVis"].forEach(function (key) {
      reflectMat.uniforms[key] = mainMat.uniforms[key];
    });
    reflectMat.uniforms.uMirror = { value: 1 };
    reflectMat.depthTest = false;
    // Additive light without accumulating canvas alpha: keeps the page's CSS
    // night sky visible through the dark gaps between reflected particles.
    reflectMat.blending = THREE.CustomBlending;
    reflectMat.blendEquation = THREE.AddEquation;
    reflectMat.blendSrc = THREE.SrcAlphaFactor;
    reflectMat.blendDst = THREE.OneFactor;
    reflectMat.blendSrcAlpha = THREE.ZeroFactor;
    reflectMat.blendDstAlpha = THREE.OneFactor;
    reflectMat.blendEquationAlpha = THREE.AddEquation;
    reflectPoints = new THREE.Points(geometry, reflectMat);
    reflectPoints.frustumCulled = false;
    reflectPoints.renderOrder = 2;
    scene.add(reflectPoints);

    geometry.userData.particleCount = TOTAL;
    geometry.userData.foliageCount = FOLIAGE;
    geometry.userData.garlandCount = GARLAND;
    geometry.userData.ornamentCount = ORNAMENTS;
  }

  /* ------------------------------------------------------------------ */
  /* 12. Floor, gifts, star, snow, motes, bursts                          */
  /* ------------------------------------------------------------------ */

  function createFloor() {
    const geo = new THREE.CircleGeometry(6.9, 128);
    geo.rotateX(-Math.PI / 2);
    floorMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uWaveAge: { value: 999 },
        uWaveStrength: { value: 0 }
      },
      vertexShader: FLOOR_VERT,
      fragmentShader: FLOOR_FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: true
    });
    floorMesh = new THREE.Mesh(geo, floorMat);
    floorMesh.position.y = 0.012;
    floorMesh.renderOrder = 1;
    floorMesh.frustumCulled = false;
    scene.add(floorMesh);
  }

  function roundedRectShape(width, height, radius) {
    const r = Math.min(radius, width * 0.5, height * 0.5);
    const x = -width * 0.5;
    const y = -height * 0.5;
    const shape = new THREE.Shape();
    shape.moveTo(x + r, y);
    shape.lineTo(x + width - r, y);
    shape.quadraticCurveTo(x + width, y, x + width, y + r);
    shape.lineTo(x + width, y + height - r);
    shape.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    shape.lineTo(x + r, y + height);
    shape.quadraticCurveTo(x, y + height, x, y + height - r);
    shape.lineTo(x, y + r);
    shape.quadraticCurveTo(x, y, x + r, y);
    shape.closePath();
    return shape;
  }

  function roundedBoxGeometry(width, height, depth, radius) {
    const shape = roundedRectShape(width, height, Math.min(radius || 0.06, width * 0.22, height * 0.22));
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: depth,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
      curveSegments: 5,
      steps: 1
    });
    geo.translate(0, 0, -depth * 0.5);
    geo.computeVertexNormals();
    return geo;
  }

  function createGift(spec) {
    const group = new THREE.Group();
    group.position.set(spec.x, 0.022, spec.z);
    group.rotation.y = spec.rot || 0;

    const bodyMat = new THREE.MeshStandardMaterial({
      color: spec.color,
      roughness: 0.5,
      metalness: 0.14,
      emissive: spec.color,
      emissiveIntensity: 0.06
    });
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: spec.ribbon,
      roughness: 0.3,
      metalness: 0.38,
      emissive: spec.ribbon,
      emissiveIntensity: 0.16
    });
    giftMaterials.push(bodyMat, ribbonMat);

    const w = spec.w;
    const h = spec.h;
    const d = spec.d;

    const body = new THREE.Mesh(roundedBoxGeometry(w, h, d, 0.07), bodyMat);
    body.position.y = h * 0.5 + 0.018;
    group.add(body);

    const lid = new THREE.Mesh(roundedBoxGeometry(w + 0.065, 0.075, d + 0.065, 0.03), bodyMat);
    lid.position.y = h + 0.01;
    group.add(lid);

    const ribbonWidth = Math.min(w, d) * 0.15 + 0.035;
    const bandZ = new THREE.Mesh(new THREE.BoxGeometry(ribbonWidth, h + 0.115, d + 0.062), ribbonMat);
    bandZ.position.y = h * 0.5 + 0.032;
    group.add(bandZ);
    const bandX = new THREE.Mesh(new THREE.BoxGeometry(w + 0.062, h + 0.115, ribbonWidth), ribbonMat);
    bandX.position.y = h * 0.5 + 0.032;
    group.add(bandX);

    // A little ribbon bow: two soft loops, a knot and two tails.
    const bow = new THREE.Group();
    bow.position.set(0, h + 0.085, 0);
    const loopGeometry = new THREE.TorusGeometry(ribbonWidth * 0.42, ribbonWidth * 0.17, 7, 20);
    [-1, 1].forEach((side) => {
      const loop = new THREE.Mesh(loopGeometry, ribbonMat);
      loop.position.set(side * ribbonWidth * 0.52, ribbonWidth * 0.28, 0);
      loop.rotation.z = side > 0 ? -0.72 : 0.72;
      loop.rotation.y = side * 0.22;
      loop.scale.set(1.16, 0.68, 0.88);
      bow.add(loop);

      const tail = new THREE.Mesh(new THREE.BoxGeometry(ribbonWidth * 0.26, 0.024, ribbonWidth * 1.2), ribbonMat);
      tail.position.set(side * ribbonWidth * 0.3, ribbonWidth * 0.06, ribbonWidth * 0.58);
      tail.rotation.y = side * 0.42;
      tail.rotation.x = 0.12;
      bow.add(tail);
    });
    const knot = new THREE.Mesh(new THREE.SphereGeometry(ribbonWidth * 0.31, 12, 9), ribbonMat);
    knot.position.y = ribbonWidth * 0.2;
    knot.scale.set(1, 0.76, 1);
    bow.add(knot);
    group.add(bow);

    group.userData.baseY = group.position.y;
    return group;
  }

  function createGifts() {
    treeExtras = new THREE.Group();
    treeExtras.renderOrder = 2;
    const gifts = [
      { x: 2.55, z: 1.78, w: 1.02, h: 0.79, d: 0.9, rot: 0.32, color: 0x8f1f2d, ribbon: 0xefcb8a },
      { x: -2.48, z: 1.48, w: 0.86, h: 0.95, d: 0.82, rot: -0.38, color: 0x0c4c55, ribbon: 0xe7c17d },
      { x: 1.34, z: 2.72, w: 0.69, h: 0.61, d: 0.66, rot: 0.14, color: 0xceb58e, ribbon: 0xa9293c },
      { x: -1.42, z: 2.48, w: 0.6, h: 0.71, d: 0.58, rot: 0.42, color: 0x154a3f, ribbon: 0xe8c68a }
    ];
    gifts.forEach((spec) => treeExtras.add(createGift(spec)));
    scene.add(treeExtras);
  }

  function makeStarTexture() {
    const size = 512;
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d");
    const cx = size / 2;
    const cy = size / 2;

    // Wide halo
    const halo = g.createRadialGradient(cx, cy, 0, cx, cy, size * 0.5);
    halo.addColorStop(0, "rgba(255,247,220,1)");
    halo.addColorStop(0.07, "rgba(255,229,165,0.92)");
    halo.addColorStop(0.19, "rgba(255,192,98,0.34)");
    halo.addColorStop(0.44, "rgba(255,170,70,0.085)");
    halo.addColorStop(0.76, "rgba(255,160,60,0)");
    g.fillStyle = halo;
    g.fillRect(0, 0, size, size);

    const ray = (angle, length, width, alpha) => {
      g.save();
      g.translate(cx, cy);
      g.rotate(angle);
      const grad = g.createLinearGradient(-length, 0, length, 0);
      grad.addColorStop(0, "rgba(255,220,150,0)");
      grad.addColorStop(0.35, "rgba(255,235,190," + alpha + ")");
      grad.addColorStop(0.5, "rgba(255,250,230," + Math.min(1, alpha * 1.4) + ")");
      grad.addColorStop(0.65, "rgba(255,235,190," + alpha + ")");
      grad.addColorStop(1, "rgba(255,220,150,0)");
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(-length, 0);
      g.lineTo(0, -width);
      g.lineTo(length, 0);
      g.lineTo(0, width);
      g.closePath();
      g.fill();
      g.restore();
    };

    ray(0, 246, 9, 0.56);
    ray(Math.PI / 2, 232, 8, 0.54);
    ray(Math.PI / 4, 150, 5, 0.25);
    ray(-Math.PI / 4, 150, 5, 0.25);

    // Five-pointed star
    g.save();
    g.translate(cx, cy);
    g.shadowColor = "rgba(255,205,105,0.95)";
    g.shadowBlur = 26;
    const outer = 132;
    const inner = 57;
    g.beginPath();
    for (let k = 0; k < 10; k++) {
      const angle = -Math.PI / 2 + (k * Math.PI) / 5;
      const radius = k % 2 === 0 ? outer : inner;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (k === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.closePath();
    const fill = g.createLinearGradient(0, -outer, 0, outer);
    fill.addColorStop(0, "rgba(255,252,238,1)");
    fill.addColorStop(0.55, "rgba(255,233,179,1)");
    fill.addColorStop(1, "rgba(255,198,105,0.96)");
    g.fillStyle = fill;
    g.fill();
    g.shadowBlur = 0;
    g.strokeStyle = "rgba(255,250,222,0.68)";
    g.lineWidth = 2;
    g.stroke();

    g.globalAlpha = 0.34;
    g.strokeStyle = "#fff7df";
    g.lineWidth = 1.4;
    for (let k = 1; k < 10; k += 2) {
      const angle = -Math.PI / 2 + (k * Math.PI) / 5;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
      g.stroke();
    }
    g.restore();

    const texture = new THREE.CanvasTexture(c);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return texture;
  }

  function makeGlowTexture() {
    const size = 256;
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d");
    const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, "rgba(255,241,210,0.85)");
    grad.addColorStop(0.12, "rgba(255,211,136,0.48)");
    grad.addColorStop(0.36, "rgba(255,178,84,0.14)");
    grad.addColorStop(0.68, "rgba(255,160,70,0.035)");
    grad.addColorStop(1, "rgba(255,150,60,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    const texture = new THREE.CanvasTexture(c);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return texture;
  }

  function createStar() {
    starMat = new THREE.SpriteMaterial({
      map: makeStarTexture(),
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending
    });
    starSprite = new THREE.Sprite(starMat);
    starSprite.position.set(0, STAR_Y, 0);
    starSprite.scale.set(4.25, 4.25, 1);
    starSprite.renderOrder = 10;
    scene.add(starSprite);

    starGlowMat = new THREE.SpriteMaterial({
      map: makeGlowTexture(),
      color: 0xffc679,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending
    });
    starGlow = new THREE.Sprite(starGlowMat);
    starGlow.position.set(0, STAR_Y, -0.5);
    starGlow.scale.set(10.8, 10.8, 1);
    starGlow.renderOrder = 9;
    scene.add(starGlow);
  }

  function createSnow() {
    const small = viewport.w < 700;
    const count = small ? 820 : 1120;
    const rand = mulberry32(728143);
    const positions = new Float32Array(count * 3);
    const phase = new Float32Array(count);
    const speed = new Float32Array(count);
    const size = new Float32Array(count);
    const drift = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      positions[i3] = (rand() * 2 - 1) * 21;
      positions[i3 + 1] = rand() * 22;
      positions[i3 + 2] = -7 + rand() * 20;
      phase[i] = rand() * TAU;
      speed[i] = 0.55 + rand() * 0.75;
      size[i] = 0.22 + Math.pow(rand(), 1.5) * 0.52;
      drift[i] = 0.4 + rand() * 0.85;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
    geo.setAttribute("aSpeed", new THREE.BufferAttribute(speed, 1));
    geo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    geo.setAttribute("aDrift", new THREE.BufferAttribute(drift, 1));

    snowMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: 1 },
        uViewScale: { value: 1 }
      },
      vertexShader: SNOW_VERT,
      fragmentShader: SNOW_FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending
    });

    snowPoints = new THREE.Points(geo, snowMat);
    snowPoints.frustumCulled = false;
    snowPoints.renderOrder = 7;
    snowPoints.visible = state.snowOn;
    scene.add(snowPoints);
  }

  function createMotes() {
    const count = 230;
    const rand = mulberry32(77113);
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const phase = new Float32Array(count);
    const speed = new Float32Array(count);
    const size = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const theta = rand() * TAU;
      const radius = 3.5 + Math.pow(rand(), 0.8) * 3.1;
      const i3 = i * 3;
      positions[i3] = Math.cos(theta) * radius;
      positions[i3 + 1] = 0.4 + rand() * 9.1;
      positions[i3 + 2] = Math.sin(theta) * radius;

      const c = rand() < 0.74 ? hexToRgb(0xffd181) : rand() < 0.5 ? hexToRgb(0xffedc2) : hexToRgb(0x9df1d8);
      const b = 0.55 + rand() * 0.55;
      colors[i3] = c[0] * b;
      colors[i3 + 1] = c[1] * b;
      colors[i3 + 2] = c[2] * b;

      phase[i] = rand() * TAU;
      speed[i] = 0.55 + rand() * 0.9;
      size[i] = 0.56 + rand() * 0.7;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
    geo.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
    geo.setAttribute("aSpeed", new THREE.BufferAttribute(speed, 1));
    geo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));

    motesMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: 1 },
        uViewScale: { value: 1 }
      },
      vertexShader: MOTE_VERT,
      fragmentShader: MOTE_FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending
    });

    motesPoints = new THREE.Points(geo, motesMat);
    motesPoints.frustumCulled = false;
    motesPoints.renderOrder = 5;
    scene.add(motesPoints);
  }

  function createBurstSystem() {
    const positions = new Float32Array(BURST_POOL * 3);
    const velocities = new Float32Array(BURST_POOL * 3);
    const colors = new Float32Array(BURST_POOL * 3);
    const birth = new Float32Array(BURST_POOL);
    const life = new Float32Array(BURST_POOL);
    const size = new Float32Array(BURST_POOL);
    const seed = new Float32Array(BURST_POOL);

    for (let i = 0; i < BURST_POOL; i++) {
      birth[i] = -1000;
      life[i] = 0.001;
      size[i] = 0.5;
      seed[i] = Math.random();
    }

    burstState.birth = birth;
    burstState.life = life;
    burstState.size = size;
    burstState.seed = seed;
    burstState.color = colors;
    burstState.velocity = velocities;

    burstGeo = new THREE.BufferGeometry();
    burstGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
    burstGeo.setAttribute("aVelocity", new THREE.BufferAttribute(velocities, 3).setUsage(THREE.DynamicDrawUsage));
    burstGeo.setAttribute("aColor", new THREE.BufferAttribute(colors, 3).setUsage(THREE.DynamicDrawUsage));
    burstGeo.setAttribute("aBirth", new THREE.BufferAttribute(birth, 1).setUsage(THREE.DynamicDrawUsage));
    burstGeo.setAttribute("aLife", new THREE.BufferAttribute(life, 1).setUsage(THREE.DynamicDrawUsage));
    burstGeo.setAttribute("aSize", new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
    burstGeo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1).setUsage(THREE.DynamicDrawUsage));

    burstMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: 1 },
        uViewScale: { value: 1 }
      },
      vertexShader: BURST_VERT,
      fragmentShader: BURST_FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending
    });

    burstPoints = new THREE.Points(burstGeo, burstMat);
    burstPoints.frustumCulled = false;
    burstPoints.renderOrder = 8;
    scene.add(burstPoints);
  }

  function writeBurstParticle(start, velocity, color, lifeSeconds, particleSize) {
    const i = burstState.cursor;
    burstState.cursor = (burstState.cursor + 1) % BURST_POOL;
    const i3 = i * 3;

    const posAttr = burstGeo.attributes.position.array;
    const velAttr = burstGeo.attributes.aVelocity.array;
    const colAttr = burstGeo.attributes.aColor.array;
    const birthAttr = burstGeo.attributes.aBirth.array;
    const lifeAttr = burstGeo.attributes.aLife.array;
    const sizeAttr = burstGeo.attributes.aSize.array;
    const seedAttr = burstGeo.attributes.aSeed.array;

    posAttr[i3] = start[0];
    posAttr[i3 + 1] = start[1];
    posAttr[i3 + 2] = start[2];

    velAttr[i3] = velocity[0];
    velAttr[i3 + 1] = velocity[1];
    velAttr[i3 + 2] = velocity[2];

    colAttr[i3] = color[0];
    colAttr[i3 + 1] = color[1];
    colAttr[i3 + 2] = color[2];

    birthAttr[i] = state.time;
    lifeAttr[i] = lifeSeconds;
    sizeAttr[i] = particleSize;
    seedAttr[i] = Math.random();
    burstState.dirty = true;
  }

  function flushBursts() {
    if (!burstState.dirty || !burstGeo) return;
    ["position", "aVelocity", "aColor", "aBirth", "aLife", "aSize", "aSeed"].forEach((name) => {
      const attr = burstGeo.attributes[name];
      if (attr) attr.needsUpdate = true;
    });
    burstState.dirty = false;
  }

  function sampleCurrentShapeOrigin() {
    let ox;
    let oy;
    let oz;
    let dx;
    let dy;
    let dz;

    if (state.shapeTarget === 1) {
      const s = starSampler.sample(Math.random);
      ox = s[0];
      oy = s[1];
      oz = s[2];
      const len = Math.hypot(ox, oy - starSampler.centerY, oz) || 1;
      dx = ox / len;
      dy = (oy - starSampler.centerY) / len + 0.22;
      dz = oz / len;
    } else if (state.shapeTarget === 2) {
      const s = heartSampler.sample(Math.random);
      ox = s[0];
      oy = s[1];
      oz = s[2];
      const len = Math.hypot(ox, oy - heartSampler.centerY, oz) || 1;
      dx = ox / len;
      dy = (oy - heartSampler.centerY) / len + 0.22;
      dz = oz / len;
    } else {
      const t = 0.045 + Math.pow(Math.random(), 0.92) * 0.91;
      const theta = Math.random() * TAU;
      const p = treePoint(t, theta, 1.02);
      ox = p[0];
      oy = p[1];
      oz = p[2];
      const radial = Math.hypot(ox, oz) || 1;
      dx = ox / radial;
      dy = 0.3 + Math.random() * 0.75;
      dz = oz / radial;
    }

    return [ox, oy, oz, dx, dy, dz];
  }

  function spawnIgniteBurst() {
    const count = 620;
    for (let i = 0; i < count; i++) {
      const origin = sampleCurrentShapeOrigin();
      const speed = (state.shapeTarget === 0 ? 1.15 : 1.7) + Math.random() * 2.5;
      const velocity = [
        origin[3] * speed + (Math.random() - 0.5) * 0.75,
        origin[4] * speed + 0.55 + Math.random() * 0.9,
        origin[5] * speed + (Math.random() - 0.5) * 0.75
      ];
      const color = pickColor(PAL_FX, Math.random);
      const boost = 1.12;
      writeBurstParticle(
        [origin[0], origin[1], origin[2]],
        velocity,
        [color[0] * boost, color[1] * boost, color[2] * boost],
        1.2 + Math.random() * 1.65,
        0.45 + Math.pow(Math.random(), 1.45) * 1.15
      );
    }
    flushBursts();
  }

  function spawnStarFountain(kind) {
    const isWish = kind === "wish";
    const isSecondWish = kind === "wish-2";
    const count = isWish ? 300 : isSecondWish ? 150 : 180;
    const palette = isWish || isSecondWish ? PAL_FX_WISH : PAL_FX;
    const spread = isWish ? 2.2 : 2.7;

    for (let i = 0; i < count; i++) {
      const angle = Math.random() * TAU;
      const horizontal = 0.15 + Math.random() * spread;
      const origin = [
        (Math.random() - 0.5) * 0.36,
        STAR_Y - 0.15 + (Math.random() - 0.5) * 0.22,
        (Math.random() - 0.5) * 0.36
      ];
      const velocity = [
        Math.cos(angle) * horizontal,
        (isWish ? 1.5 : 1.1) + Math.random() * (isWish ? 2.4 : 2.6),
        Math.sin(angle) * horizontal
      ];
      const color = pickColor(palette, Math.random);
      const boost = 1.16;
      writeBurstParticle(
        origin,
        velocity,
        [color[0] * boost, color[1] * boost, color[2] * boost],
        1.35 + Math.random() * (isWish ? 1.8 : 1.45),
        0.4 + Math.pow(Math.random(), 1.35) * 0.95
      );
    }
    flushBursts();
  }

  /* ------------------------------------------------------------------ */
  /* 13. Camera, viewport & pointer controls                              */
  /* ------------------------------------------------------------------ */

  function applyViewportUniforms() {
    const dpr = renderer.getPixelRatio();
    viewport.pixelRatio = dpr;
    viewport.viewScale = viewport.compact
      ? clamp(viewport.h / 760, 0.46, 0.62)
      : viewport.stacked
      ? clamp(viewport.h / 1080, 0.8, 1.04)
      : clamp(viewport.h / 900, 0.86, 1.28);

    if (mainMat) {
      mainMat.uniforms.uPixelRatio.value = dpr;
      mainMat.uniforms.uViewScale.value = viewport.viewScale;
    }
    if (floorMat) {
      // floor shader has no pixel-size uniforms
    }
    if (snowMat) {
      snowMat.uniforms.uPixelRatio.value = dpr;
      snowMat.uniforms.uViewScale.value = viewport.viewScale;
    }
    if (motesMat) {
      motesMat.uniforms.uPixelRatio.value = dpr;
      motesMat.uniforms.uViewScale.value = viewport.viewScale;
    }
    if (burstMat) {
      burstMat.uniforms.uPixelRatio.value = dpr;
      burstMat.uniforms.uViewScale.value = viewport.viewScale;
    }
  }

  function onResize() {
    if (!renderer || !camera) return;
    const w = Math.max(320, window.innerWidth);
    const h = Math.max(320, window.innerHeight);
    state.width = w;
    state.height = h;
    viewport.w = w;
    viewport.h = h;

    const aspect = w / h;
    const compact = h < 520 && aspect > 1.4;
    const stacked = !compact && (w < 760 || (w < 1050 && aspect < 1.15));
    viewport.stacked = stacked;
    viewport.compact = compact;
    state.stacked = stacked;
    state.compact = compact;
    app.classList.toggle("is-stacked", stacked);
    app.classList.toggle("is-compact", compact);

    // Fit the tree between the copy (or top bar) and the bottom dock, so it
    // never collides with the buttons on short screens.
    const topbar = $(".topbar");
    const heroCopy = $(".hero__copy");
    const hud = $(".hud");
    const hudPadBottom = hud ? parseFloat(window.getComputedStyle(hud).paddingBottom) || 0 : 26;
    const dockHeight = shapeSwitch.offsetHeight || 56;
    const topGap = stacked || compact ? Math.max(10, h * 0.018) : 4;
    const bottomGap = stacked || compact ? Math.max(10, h * 0.014) : 14;
    let topAvail = stacked
      ? (heroCopy ? heroCopy.getBoundingClientRect().bottom + topGap : h * 0.34)
      : (topbar ? topbar.offsetHeight + topGap : h * 0.12);
    let bottomAvail = h - hudPadBottom - dockHeight - bottomGap;
    if (!isFinite(topAvail) || topAvail < h * 0.08) topAvail = h * (stacked ? 0.34 : 0.12);
    if (bottomAvail - topAvail < h * 0.22) {
      topAvail = h * (stacked ? 0.34 : 0.12);
      bottomAvail = h * 0.86;
    }

    const wantHalfW = stacked ? (w < 600 ? 4.55 : 4.85) : 4.0;
    const horizontalTan = wantHalfW / (BASE_RADIUS * aspect);
    const visualHeight = 11.05;
    const targetFrac = clamp((bottomAvail - topAvail) / h, 0.24, 0.92);
    let vTan = Math.max(visualHeight / (2 * BASE_RADIUS * targetFrac), horizontalTan);
    const offsetX = stacked || compact ? 0 : -w * (w >= 1280 ? 0.132 : 0.118);
    let offsetY = 0;

    // Numerically fit the top star and the front of the tree base / gifts, so
    // perspective never tucks the gift boxes beneath the bottom dock.
    const savedRadius = state.radius;
    state.radius = BASE_RADIUS;
    updateCameraPosition();
    camera.updateMatrixWorld(true);
    const anchorTop = new THREE.Vector3(0, STAR_Y + 1.08, 0);
    // On wide screens the fit also leaves room for the ice-lake reflection.
    const anchorBottom = new THREE.Vector3(0, stacked || compact ? 0.03 : -3.8, 3.2);
    const projected = new THREE.Vector3();
    const desiredMid = (topAvail + bottomAvail) * 0.5;
    const availableH = Math.max(60, bottomAvail - topAvail);

    for (let iteration = 0; iteration < 10; iteration++) {
      camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(vTan));
      camera.aspect = aspect;
      camera.setViewOffset(w, h, offsetX, offsetY, w, h);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);

      projected.copy(anchorTop).project(camera);
      const topPx = (1 - projected.y) * 0.5 * h;
      projected.copy(anchorBottom).project(camera);
      const bottomPx = (1 - projected.y) * 0.5 * h;
      const heightNow = Math.max(1, bottomPx - topPx);
      const midNow = (topPx + bottomPx) * 0.5;

      vTan = Math.max(horizontalTan, vTan * Math.pow(heightNow / availableH, 0.82));
      offsetY += (midNow - desiredMid) * 0.82;
    }

    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(vTan));
    camera.aspect = aspect;
    camera.setViewOffset(w, h, offsetX, offsetY, w, h);
    camera.updateProjectionMatrix();
    state.radius = savedRadius;
    updateCameraPosition();
    camera.updateMatrixWorld(true);

    const dprCap = w < 700 ? 1.6 : 1.8;
    renderer.setPixelRatio(state.eco
      ? Math.min(window.devicePixelRatio || 1, dprCap, 0.72)
      : Math.min(window.devicePixelRatio || 1, dprCap));
    renderer.setSize(w, h, false);
    applyViewportUniforms();
    if (mainMat) mainMat.uniforms.uMirrorVis.value = stacked || compact || state.eco ? 0 : 1;
    if (reflectPoints) reflectPoints.visible = !stacked && !compact && !state.eco;
    syncWishTags();

    window.requestAnimationFrame(updateShapeThumb);
  }

  function updateCameraPosition() {
    if (!camera) return;
    const sinP = Math.sin(state.polar);
    const cosP = Math.cos(state.polar);
    camera.position.set(
      SHAPE_CENTER.x + state.radius * sinP * Math.sin(state.azimuth),
      SHAPE_CENTER.y + state.radius * cosP,
      SHAPE_CENTER.z + state.radius * sinP * Math.cos(state.azimuth)
    );
    camera.lookAt(SHAPE_CENTER.x, SHAPE_CENTER.y, SHAPE_CENTER.z);
    if (mainMat) mainMat.uniforms.uYaw.value = state.azimuth;
  }

  function bindCanvasControls() {
    canvas.addEventListener("pointerdown", (event) => {
      if (state.activeOverlay) return;
      if (event.pointerType === "mouse" && event.button !== 0) return;
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch (error) {
        /* ignore */
      }
      state.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

      if (state.pointers.size === 1) {
        state.drag = {
          id: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          moved: false,
          startTime: performance.now()
        };
        state.dragging = true;
        canvas.classList.add("is-dragging");
      } else if (state.pointers.size === 2) {
        const pts = Array.from(state.pointers.values());
        state.pinch = {
          dist: Math.max(1, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)),
          radius: state.radiusTarget
        };
        if (state.drag) state.drag.moved = true;
        state.dragging = true;
      }
      state.orbitPauseUntil = performance.now() + 2600;
    });

    canvas.addEventListener("pointermove", (event) => {
      const info = state.pointers.get(event.pointerId);
      if (!info) return;
      const dx = event.clientX - info.x;
      const dy = event.clientY - info.y;
      info.x = event.clientX;
      info.y = event.clientY;

      if (state.pointers.size === 1 && state.drag && state.drag.id === event.pointerId) {
        if (
          Math.hypot(event.clientX - state.drag.startX, event.clientY - state.drag.startY) > 6
        ) {
          state.drag.moved = true;
        }
        if (state.drag.moved) {
          state.azimuthTarget -= dx * 0.0062;
          state.polarTarget = clamp(state.polarTarget - dy * 0.0048, 1.16, 1.66);
          state.orbitPauseUntil = performance.now() + 2400;
        }
      } else if (state.pointers.size === 2 && state.pinch) {
        const pts = Array.from(state.pointers.values());
        const dist = Math.max(1, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
        state.radiusTarget = clamp((state.pinch.radius * state.pinch.dist) / dist, 10.5, 23);
        state.orbitPauseUntil = performance.now() + 2400;
      }
    });

    const endPointer = (event) => {
      if (!state.pointers.has(event.pointerId)) return;
      state.pointers.delete(event.pointerId);
      try {
        canvas.releasePointerCapture(event.pointerId);
      } catch (error) {
        /* ignore */
      }

      if (state.pointers.size === 0) {
        const drag = state.drag;
        if (
          drag &&
          drag.id === event.pointerId &&
          !drag.moved &&
          event.type === "pointerup" &&
          performance.now() - drag.startTime < 560 &&
          event.button === 0
        ) {
          ignite({ source: "canvas" });
        }
        state.drag = null;
        state.pinch = null;
        state.dragging = false;
        canvas.classList.remove("is-dragging");
        state.orbitPauseUntil = performance.now() + 2200;
      } else if (state.pointers.size === 1) {
        const entry = state.pointers.entries().next().value;
        state.drag = {
          id: entry[0],
          startX: entry[1].x,
          startY: entry[1].y,
          moved: true,
          startTime: performance.now()
        };
        state.pinch = null;
      }
    };

    canvas.addEventListener("pointerup", endPointer);
    canvas.addEventListener("pointercancel", endPointer);

    canvas.addEventListener(
      "wheel",
      (event) => {
        if (state.activeOverlay) return;
        event.preventDefault();
        state.radiusTarget = clamp(state.radiusTarget * Math.exp(event.deltaY * 0.0008), 10.5, 23);
        state.orbitPauseUntil = performance.now() + 2400;
      },
      { passive: false }
    );

    canvas.addEventListener("contextmenu", (event) => event.preventDefault());
  }

  /* ------------------------------------------------------------------ */
  /* 14. Interactions: ignite, shapes, snow, music, fullscreen            */
  /* ------------------------------------------------------------------ */

  function ignite(options) {
    if (!state.ready) return;
    const opts = options || {};
    state.lightTarget = 1.0;
    state.waveAge = 0;
    state.waveStrength = 1.0;
    state.pulse = 1.0;
    state.igniteCount += 1;
    state.orbitPauseUntil = performance.now() + 1700;

    spawnIgniteBurst();
    state.pendingBursts.push({ at: state.time + 0.27, kind: opts.wish ? "wish" : "star" });
    if (opts.wish) {
      state.pendingBursts.push({ at: state.time + 0.62, kind: "wish-2" });
    }

    igniteBtn.classList.add("is-lit");
    igniteLabel.textContent = "星光已点亮";
    window.clearTimeout(state.igniteLabelTimer);
    state.igniteLabelTimer = window.setTimeout(() => {
      igniteBtn.classList.remove("is-lit");
      igniteLabel.textContent = "再次点亮";
    }, 2400);

    audio.chime(opts.wish ? "wish" : "ignite");
    if (!opts.wish && !opts.silent) {
      showToast("星光已点亮，愿此刻的心愿都被听见。", 2600);
    }
  }

  function updateShapeThumb() {
    if (!shapeSwitch) return;
    const active = $(".shape-btn.is-active", shapeSwitch);
    if (!active) return;
    shapeThumb.style.left = active.offsetLeft + "px";
    shapeThumb.style.width = active.offsetWidth + "px";
  }

  function updateShapeUI() {
    shapeButtons.forEach((button) => {
      const shape = Number(button.dataset.shape);
      const active = shape === state.shapeTarget;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-selected", active ? "true" : "false");
      button.tabIndex = active ? 0 : -1;
    });
    window.requestAnimationFrame(updateShapeThumb);
  }

  function setShape(index, options) {
    const opts = options || {};
    const target = clamp(Number(index) || 0, 0, 2);
    const changed = target !== state.shapeTarget;
    state.shapeTarget = target;
    updateShapeUI();
    if (!changed || opts.silent) return;

    showToast(SHAPE_MESSAGES[target], 2600);
    audio.chime("shape");
    state.orbitPauseUntil = performance.now() + 1200;
  }

  function resetCamera() {
    const delta = ((0.28 - state.azimuthTarget + Math.PI) % TAU + TAU) % TAU - Math.PI;
    state.azimuthTarget += delta;
    state.polarTarget = 1.52;
    state.radiusTarget = BASE_RADIUS;
    state.orbitPauseUntil = performance.now() + 500;
    showToast("视角已归位。", 1800);
  }

  function updateSnowUI() {
    snowBtn.classList.toggle("is-on", state.snowOn);
    snowBtn.setAttribute("aria-pressed", state.snowOn ? "true" : "false");
    snowBtn.setAttribute("aria-label", state.snowOn ? "关闭飘雪" : "开启飘雪");
    if (snowPoints) snowPoints.visible = state.snowOn;
  }

  function toggleSnow() {
    state.snowOn = !state.snowOn;
    updateSnowUI();
    showToast(state.snowOn ? "雪景已开启，慢慢听雪落的声音。" : "雪景已关闭。", 2200);
  }

  function updateMusicUI() {
    musicBtn.classList.toggle("is-on", state.musicOn);
    musicBtn.setAttribute("aria-pressed", state.musicOn ? "true" : "false");
    musicBtn.setAttribute("aria-label", state.musicOn ? "关闭背景音乐" : "开启背景音乐");
  }

  async function toggleMusic() {
    if (state.musicOn) {
      await audio.setMusic(false);
      state.musicOn = false;
      updateMusicUI();
      showToast("音乐已关闭。", 2000);
      return;
    }
    try {
      await audio.setMusic(true);
      state.musicOn = true;
      updateMusicUI();
      showToast("音乐已开启 · 一首为你亮的音乐盒小夜曲。", 3000);
    } catch (error) {
      state.musicOn = false;
      updateMusicUI();
      showToast("当前浏览器无法播放音频，画面依然为你而亮。", 3200);
    }
  }

  function updateFullscreenUI() {
    const isFullscreen = Boolean(document.fullscreenElement);
    if (fullscreenIconUse) fullscreenIconUse.setAttribute("href", isFullscreen ? "#i-collapse" : "#i-expand");
    if (fullscreenLabel) fullscreenLabel.textContent = isFullscreen ? "退出全屏" : "全屏";
    fullscreenBtn.setAttribute("aria-label", isFullscreen ? "退出全屏" : "进入全屏");
  }

  function toggleFullscreen() {
    if (!document.fullscreenEnabled) {
      showToast("当前浏览器不支持全屏，试试按 F11。", 2600);
      return;
    }
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      const request = document.documentElement.requestFullscreen();
      if (request && request.catch) request.catch(() => showToast("无法进入全屏，试试按 F11。", 2600));
    }
  }

  /* ------------------------------------------------------------------ */
  /* 15. Per-frame update & render                                        */
  /* ------------------------------------------------------------------ */

  function updateScene(dt) {
    if (!scene || !renderer || !camera) return;
    state.time += dt;

    const morphTarget = state.shapeTarget;
    state.shapeValue = damp(state.shapeValue, morphTarget, 3.3, dt);
    if (Math.abs(morphTarget - state.shapeValue) < 0.002) state.shapeValue = morphTarget;

    state.lightLevel = damp(state.lightLevel, state.lightTarget, 1.9, dt);
    if (state.waveAge < 4) {
      state.waveAge += dt;
      state.waveStrength = Math.exp(-state.waveAge * 1.16);
      if (state.waveAge >= 3.8) state.waveStrength = 0;
    } else if (state.waveStrength !== 0) {
      state.waveStrength = 0;
    }
    state.pulse = damp(state.pulse, 0, 3.0, dt);

    const wavePos = -0.9 + state.waveAge * 7.25;

    // Auto-rotate gently unless someone is steering.
    const nowMs = performance.now();
    if (!state.reduced && !state.dragging && !state.activeOverlay && nowMs > state.orbitPauseUntil) {
      state.azimuthTarget += 0.052 * dt;
    }

    state.azimuth = damp(state.azimuth, state.azimuthTarget, 4.5, dt);
    state.polar = damp(state.polar, state.polarTarget, 5.0, dt);
    state.radius = damp(state.radius, state.radiusTarget, 4.0, dt);
    updateCameraPosition();

    if (mainMat) {
      mainMat.uniforms.uTime.value = state.time;
      mainMat.uniforms.uMorph.value = state.shapeValue;
      mainMat.uniforms.uLightLevel.value = state.lightLevel;
      mainMat.uniforms.uWavePos.value = wavePos;
      mainMat.uniforms.uWaveStrength.value = state.waveStrength;
      // The lake only mirrors the living tree; the star and heart forms float above it.
      mainMat.uniforms.uMirrorVis.value = state.stacked || state.compact || state.eco ? 0 : Math.max(0, 1 - state.shapeValue * 5);
    }
    if (reflectPoints) reflectPoints.visible = !state.stacked && !state.compact && !state.eco && state.shapeValue < 0.05;

    if (floorMat) {
      floorMat.uniforms.uTime.value = state.time;
      floorMat.uniforms.uWaveAge.value = state.waveAge;
      floorMat.uniforms.uWaveStrength.value = state.waveStrength;
    }

    if (snowMat) snowMat.uniforms.uTime.value = state.time;
    if (snowPoints) snowPoints.visible = state.snowOn && !state.eco;
    if (motesPoints) motesPoints.visible = !state.eco;
    if (motesMat) motesMat.uniforms.uTime.value = state.time;
    if (burstMat) burstMat.uniforms.uTime.value = state.time;

    if (skyGroup) {
      skyGroup.rotation.y = state.reduced ? 0 : state.time * 0.0032;
    }

    // Star & soft halo: present in tree mode, faded away during morphs.
    const treeAmount = clamp(1 - state.shapeValue, 0, 1);
    const starPresence = smoothstep(0.0, 0.2, treeAmount);
    if (starSprite && starGlow) {
      const breathe = 1 + 0.055 * Math.sin(state.time * 1.55) + 0.3 * state.pulse;
      const starSize = 4.25 * starPresence * breathe;
      starSprite.scale.set(starSize, starSize, 1);
      const glowSize = 10.8 * starPresence * (1 + 0.08 * Math.sin(state.time * 1.05 + 1) + 0.34 * state.pulse);
      starGlow.scale.set(glowSize, glowSize, 1);
      starMat.opacity = starPresence;
      starGlowMat.opacity = 0.56 * starPresence;
      starSprite.visible = starPresence > 0.01;
      starGlow.visible = starPresence > 0.01;
    }

    // Gifts sink softly into the snow when leaving tree form.
    if (treeExtras) {
      const giftScale = clamp(1 - smoothstep(0, 0.42, state.shapeValue), 0.001, 1);
      treeExtras.scale.set(1, giftScale, 1);
      treeExtras.visible = giftScale > 0.015;
    }

    // Delayed bursts (star fountain after the wave reaches the top).
    for (let i = state.pendingBursts.length - 1; i >= 0; i--) {
      const item = state.pendingBursts[i];
      if (state.time >= item.at) {
        state.pendingBursts.splice(i, 1);
        spawnStarFountain(item.kind);
      }
    }

    updateWishTags();
  }

  function animate(now) {
    window.requestAnimationFrame(animate);
    if (!state.ready) return;
    if (!state.lastFrame) state.lastFrame = now;
    const rawDt = now - state.lastFrame;
    const dt = Math.min(0.05, Math.max(0.001, rawDt / 1000));
    state.lastFrame = now;
    // Runtime safeguard for throttled GPUs, remote desktops and browsers that
    // report a hardware renderer but cannot hold ~30 fps on 35k lit points.
    if (!state.eco && !state.reduced) {
      if (!state.perfT0 || rawDt > 400) {
        state.perfT0 = now;
        state.perfTicks = 0;
      } else {
        state.perfTicks += 1;
        const elapsed = now - state.perfT0;
        if (elapsed >= 2400) {
          if (state.perfTicks / (elapsed / 1000) < 26) {
            state.eco = true;
            onResize();
          }
          state.perfT0 = now;
          state.perfTicks = 0;
        }
      }
    }
    updateScene(dt);
    renderer.render(scene, camera);
  }

  /* ------------------------------------------------------------------ */
  /* 16. Bind UI, keyboard shortcuts & global events                      */
  /* ------------------------------------------------------------------ */

  function bindUI() {
    const openWish = () => openOverlay("wish", { focus: wishName });
    const openWall = () => openOverlay("wall", { focus: $(".modal__close", wallOverlay) });

    openWishBtn.addEventListener("click", openWish);
    wishHeroBtn.addEventListener("click", openWish);
    openWishFromWall.addEventListener("click", openWish);
    openWishWallBtn.addEventListener("click", openWall);
    wishTicker.addEventListener("click", openWall);
    openWishWallFromModal.addEventListener("click", openWall);

    $$("[data-close]").forEach((element) => {
      element.addEventListener("click", () => closeOverlay(element.dataset.close));
    });

    wishForm.addEventListener("submit", handleWishSubmit);
    wishText.addEventListener("input", updateWishCounter);
    wishName.addEventListener("input", () => {
      if (wishError.textContent) wishError.textContent = "";
    });

    igniteBtn.addEventListener("click", () => ignite({ source: "button" }));
    musicBtn.addEventListener("click", toggleMusic);
    snowBtn.addEventListener("click", toggleSnow);
    fullscreenBtn.addEventListener("click", toggleFullscreen);
    document.addEventListener("fullscreenchange", updateFullscreenUI);
    fallbackReload.addEventListener("click", () => window.location.reload());

    shapeButtons.forEach((button) => {
      button.addEventListener("click", () => setShape(Number(button.dataset.shape)));
    });

    shapeSwitch.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      event.preventDefault();
      const direction = event.key === "ArrowRight" ? 1 : -1;
      const next = (state.shapeTarget + direction + 3) % 3;
      setShape(next);
      const nextButton = shapeButtons.find((button) => Number(button.dataset.shape) === next);
      if (nextButton) nextButton.focus();
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Tab" && state.activeOverlay) {
        trapOverlayFocus(event);
        return;
      }
      if (event.key === "Escape" && state.activeOverlay) {
        event.preventDefault();
        closeOverlay(state.activeOverlay);
        return;
      }
      if (state.activeOverlay) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;

      const tag = (document.activeElement && document.activeElement.tagName || "").toLowerCase();
      const typing = tag === "input" || tag === "textarea" || (document.activeElement && document.activeElement.isContentEditable);
      if (typing) return;

      const key = event.key.toLowerCase();
      if (key === "1") setShape(0);
      else if (key === "2") setShape(1);
      else if (key === "3") setShape(2);
      else if (key === "r") resetCamera();
      else if (key === "m") toggleMusic();
      else if (key === "n") toggleSnow();
      else if (key === "f") toggleFullscreen();
      else if (event.code === "Space" && tag !== "button") {
        event.preventDefault();
        ignite({ source: "keyboard" });
      }
    });

    window.addEventListener("resize", onResize);
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", onResize);
    }
    document.addEventListener("visibilitychange", () => {
      state.lastFrame = performance.now();
    });
  }

  /* ------------------------------------------------------------------ */
  /* 17. Loader / fallback / boot                                         */
  /* ------------------------------------------------------------------ */

  function setLoader(progress, text) {
    const pct = clamp(Math.round(progress), 0, 100);
    loaderBar.style.width = pct + "%";
    loaderPct.textContent = pct + "%";
    if (text) loaderStatus.textContent = text;
  }

  function showFallback(error) {
    if (window.console && console.error) console.error("[NOËL] initialization failed:", error);
    loader.classList.add("is-hidden");
    fallback.hidden = false;
    app.classList.remove("is-loading");
  }

  async function init() {
    const started = performance.now();
    bindUI();
    updateWishUI();
    updateSnowUI();
    updateMusicUI();
    updateFullscreenUI();
    updateShapeUI();
    updateWishCounter();
    startTicker();

    try {
      setLoader(7, "正在唤醒极光…");
      await nextFrame();

      setupRenderer();
      setLoader(18, "正在铺开极光夜空…");
      await nextFrame();

      createSky();
      setLoader(34, "正在收集三万五千颗微光…");
      await nextFrame();

      createTreeParticles();
      setLoader(58, "正在点亮枝头的星光…");
      await nextFrame();

      createFloor();
      createGifts();
      createStar();
      createSnow();
      createMotes();
      createBurstSystem();

      setLoader(82, "正在挂上心愿…");
      bindCanvasControls();
      onResize();
      updateShapeThumb();
      await nextFrame();

      if (document.fonts && document.fonts.ready) {
        await Promise.race([document.fonts.ready, wait(1800)]);
      }
      onResize();
      updateShapeThumb();

      // First render while the loader is still covering the scene, so nothing pops.
      state.time = 0;
      state.azimuth = state.azimuthTarget;
      state.polar = state.polarTarget;
      state.radius = state.radiusTarget;
      updateCameraPosition();
      updateScene(0.016);
      renderer.render(scene, camera);

      setLoader(96, "正在挂上心愿…");
      await nextFrame();
      setLoader(100, "圣诞快乐");
      const elapsed = performance.now() - started;
      await wait(Math.max(0, 1350 - elapsed));
      await wait(220);

      state.ready = true;
      state.lastFrame = performance.now();
      app.classList.remove("is-loading");
      app.classList.add("is-ready");
      loader.classList.add("is-hidden");
      window.setTimeout(() => {
        loader.hidden = true;
      }, 1000);

      window.requestAnimationFrame(animate);

      if (state.stacked && !state.reduced) {
        window.setTimeout(() => {
          if (!state.activeOverlay) showToast("单指旋转视角，轻触树身点亮星光。", 4200);
        }, 1250);
      }
    } catch (error) {
      showFallback(error);
    }
  }

  // A small, documented hook for debugging and automated verification.
  window.__NOEL__ = {
    get ready() {
      return state.ready;
    },
    ignite: ignite,
    setShape: setShape,
    resetCamera: resetCamera,
    toggleSnow: toggleSnow,
    toggleMusic: toggleMusic,
    openOverlay: openOverlay,
    closeOverlay: closeOverlay,
    debugSetVisibility: function (name, visible) {
      const layers = {
        sky: skyGroup,
        snow: snowPoints,
        motes: motesPoints,
        main: mainPoints,
        reflect: reflectPoints,
        bursts: burstPoints,
        floor: floorMesh,
        gifts: treeExtras,
        star: starSprite,
        glow: starGlow
      };
      const layer = layers[name];
      if (layer) layer.visible = Boolean(visible);
      return Boolean(layer);
    },
    debugSetSkySize: function (size) {
      if (!skyGroup) return false;
      skyGroup.traverse(function (obj) {
        if (obj.isPoints && obj.material && obj.material.isPointsMaterial) obj.material.size = size;
      });
      return true;
    },
    debugProject: function (x, y, z) {
      if (!camera) return null;
      const v = new THREE.Vector3(x, y, z).project(camera);
      return { px: (v.x * 0.5 + 0.5) * state.width, py: (-v.y * 0.5 + 0.5) * state.height, z: v.z, fov: camera.fov };
    },
    debugSetRange: function (start, count) {
      if (!mainPoints) return false;
      mainPoints.geometry.setDrawRange(start, count);
      return true;
    },
    debugAdvance: function (seconds) {
      if (!state.ready) return 0;
      const steps = Math.max(1, Math.ceil(seconds * 60));
      for (let i = 0; i < steps; i++) updateScene(1 / 60);
      renderer.render(scene, camera);
      return state.time;
    },
    getState: function () {
      return {
        ready: state.ready,
        time: state.time,
        shapeTarget: state.shapeTarget,
        shapeValue: state.shapeValue,
        azimuth: state.azimuth,
        azimuthTarget: state.azimuthTarget,
        polarTarget: state.polarTarget,
        radiusTarget: state.radiusTarget,
        igniteCount: state.igniteCount,
        lightLevel: state.lightLevel,
        reduced: state.reduced,
        snowOn: state.snowOn,
        musicOn: state.musicOn,
        audio: audio.getState(),
        activeOverlay: state.activeOverlay,
        wishes: getAllWishes().length,
        userWishes: userWishes.length,
        stacked: state.stacked,
        eco: state.eco,
        soft: state.soft,
        particles: mainPoints ? mainPoints.geometry.attributes.position.count : 0,
        reflection: Boolean(reflectPoints && reflectPoints.visible && mainMat && mainMat.uniforms.uMirrorVis.value > 0),
        wishTags: wishTagEls.filter(function (el) { return el.classList.contains("is-on"); }).length,
        pixelRatio: renderer ? renderer.getPixelRatio() : 0
      };
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();

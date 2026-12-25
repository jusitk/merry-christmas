/* ==========================================================================
   给智涵的圣诞来信 — interaction & snow-globe snow
   No dependencies. Everything below is local, tiny and progressively enhanced.
   ========================================================================== */
(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const mobileQuery = window.matchMedia('(max-width: 980px)');

  /* ── Elements ─────────────────────────────────────────────────────────── */
  const stage = $('#stage');
  const coverPanel = $('#coverPanel');
  const letter = $('#letter');
  const letterColumn = $('.letter-column');
  const openBtn = $('#openLetter');
  const foldBtn = $('#foldLetter');
  const globeTap = $('#globeTap');
  const globeStage = $('.globe-stage');
  const globeGlass = $('.globe__glass');
  const letterTitle = $('#letterTitle');
  const soundToggle = $('#soundToggle');
  const music = $('#musicLoop');
  const drawFortuneBtn = $('#drawFortuneBtn');
  const psShake = $('#psShake');
  const shareBtn = $('#shareBtn');

  const fortuneDialog = $('#fortuneDialog');
  const fortuneCard = $('#fortuneCard');
  const fortuneLabel = $('#fortuneLabel');
  const fortuneNo = $('#fortuneNo');
  const fortuneTitle = $('#fortuneTitle');
  const fortuneText = $('#fortuneText');
  const fortuneAgain = $('#fortuneAgain');
  const fortuneAccept = $('#fortuneAccept');
  const fortuneClose = $('#fortuneClose');

  const toast = $('#toast');

  /* ── State ────────────────────────────────────────────────────────────── */
  let isOpen = false;
  let soundOn = false;
  let userDisabledMusic = false;
  let soundFadeTimer = 0;
  let openScrollTimer = 0;
  let foldFocusTimer = 0;
  let shakeTimer = 0;
  let fortuneTimer = 0;
  let toastTimer = 0;
  let lastFortuneIndex = -1;

  /* ── Helpers ──────────────────────────────────────────────────────────── */
  function setInert(el, value) {
    el.inert = value;
    if (value) el.setAttribute('inert', '');
    else el.removeAttribute('inert');
  }

  function setAria(el, value) {
    if (value === null) el.removeAttribute('aria-hidden');
    else el.setAttribute('aria-hidden', value);
  }

  function scrollToY(y, smooth = true) {
    try {
      window.scrollTo({ top: y, left: 0, behavior: smooth && !reduceMotion.matches ? 'smooth' : 'auto' });
    } catch (_) {
      window.scrollTo(0, y);
    }
  }

  function showToast(message) {
    if (!toast) return;
    window.clearTimeout(toastTimer);
    toast.textContent = message;
    toast.classList.add('is-visible');
    toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 2900);
  }

  /* ── Music box ────────────────────────────────────────────────────────── */
  const MUSIC_VOLUME = 0.58;

  function setSoundState(on) {
    soundOn = Boolean(on) && Boolean(music) && !music.paused;
    if (!on) soundOn = false;
    soundToggle.setAttribute('aria-pressed', String(soundOn));
    soundToggle.setAttribute('aria-label', soundOn ? '关闭音乐盒' : '打开音乐盒');
  }

  function startMusic() {
    if (!music || soundOn) return;
    window.clearInterval(soundFadeTimer);
    try {
      music.volume = 0;
      const playPromise = music.play();
      setSoundState(true);
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise.then(() => {
          if (!music.paused) {
            soundOn = true;
            soundToggle.setAttribute('aria-pressed', 'true');
            soundToggle.setAttribute('aria-label', '关闭音乐盒');
          }
        }).catch(() => {
          window.clearInterval(soundFadeTimer);
          setSoundState(false);
        });
      }
      if (reduceMotion.matches) {
        music.volume = MUSIC_VOLUME;
      } else {
        soundFadeTimer = window.setInterval(() => {
          if (music.paused || !soundOn) {
            window.clearInterval(soundFadeTimer);
            return;
          }
          music.volume = Math.min(MUSIC_VOLUME, music.volume + 0.035);
          if (music.volume >= MUSIC_VOLUME) window.clearInterval(soundFadeTimer);
        }, 65);
      }
    } catch (_) {
      setSoundState(false);
    }
  }

  function stopMusic() {
    window.clearInterval(soundFadeTimer);
    if (music) {
      music.pause();
      try { music.currentTime = 0; } catch (_) { /* not loaded yet */ }
    }
    setSoundState(false);
  }

  soundToggle.addEventListener('click', () => {
    if (soundOn) {
      userDisabledMusic = true;
      stopMusic();
    } else {
      userDisabledMusic = false;
      startMusic();
    }
  });

  /* ── Open / fold the letter ───────────────────────────────────────────── */
  function openLetter(options = {}) {
    if (isOpen) return;
    const { focus = true } = options;
    isOpen = true;

    window.clearTimeout(openScrollTimer);
    window.clearTimeout(foldFocusTimer);

    setInert(coverPanel, true);
    setAria(coverPanel, 'true');
    setInert(letter, false);
    setAria(letter, null);
    stage.classList.add('is-open');
    document.body.dataset.state = 'open';
    globeTap.setAttribute('aria-label', '摇一摇雪球，抽取好哥们圣诞签');

    if (!userDisabledMusic) startMusic();
    burstSnow(0.62);

    openScrollTimer = window.setTimeout(() => {
      if (!isOpen) return;
      if (mobileQuery.matches) {
        window.clearTimeout(foldFocusTimer);
        // Land the paper flush with the top of the viewport; the extra open-state
        // bottom padding gives the page enough scroll range to get there.
        const top = letterColumn.getBoundingClientRect().top + window.pageYOffset;
        scrollToY(Math.max(0, top), true);
      }
      if (focus) {
        try { letterTitle.focus({ preventScroll: true }); } catch (_) { letterTitle.focus(); }
      }
    }, reduceMotion.matches ? 40 : 360);
  }

  function closeLetter() {
    if (!isOpen) return;
    isOpen = false;

    window.clearTimeout(openScrollTimer);
    window.clearTimeout(foldFocusTimer);

    stage.classList.remove('is-open');
    document.body.dataset.state = 'cover';
    setAria(coverPanel, null);
    setInert(coverPanel, false);
    setAria(letter, 'true');
    setInert(letter, true);
    globeTap.setAttribute('aria-label', '拆开这封圣诞来信');
    stopMusic();

    foldFocusTimer = window.setTimeout(() => {
      if (isOpen) return;
      if (window.pageYOffset > 6) scrollToY(0, true);
      if (!fortuneDialog.open) {
        try { openBtn.focus({ preventScroll: true }); } catch (_) { openBtn.focus(); }
      }
    }, 40);

    window.setTimeout(() => {
      if (!isOpen && !fortuneDialog.open) openBtn.focus({ preventScroll: true });
    }, reduceMotion.matches ? 90 : 520);
  }

  openBtn.addEventListener('click', () => openLetter());
  foldBtn.addEventListener('click', () => closeLetter());

  /* ── Globe shake + snow burst ─────────────────────────────────────────── */
  function shakeGlobe() {
    if (!globeStage) return;
    globeStage.classList.remove('is-shaking');
    // Force a reflow so repeated shakes replay the animation.
    void globeStage.offsetWidth;
    globeStage.classList.add('is-shaking');
    window.clearTimeout(shakeTimer);
    shakeTimer = window.setTimeout(() => globeStage.classList.remove('is-shaking'), 950);
  }

  function requestFortune() {
    if (fortuneDialog.open) return;
    window.clearTimeout(fortuneTimer);
    shakeGlobe();
    burstSnow(1);
    fortuneTimer = window.setTimeout(openFortune, reduceMotion.matches ? 40 : 520);
  }

  globeTap.addEventListener('click', () => {
    if (!isOpen) openLetter();
    else requestFortune();
  });
  drawFortuneBtn.addEventListener('click', requestFortune);
  psShake.addEventListener('click', requestFortune);

  /* ── Good-buddy fortune slips ─────────────────────────────────────────── */
  const FORTUNES = [
    {
      label: '上上签',
      title: '好事成双',
      text: '圣诞老人今年不送礼物了——他把你想要的好运，全打包进了新的一年。学习顺手，心里有光，笑点低一点，快乐多一点。'
    },
    {
      label: '好运签',
      title: '逢考必过',
      text: '你认真写下的每一笔，都会在成绩单上开花。愿考场上的你：下笔有神，会的全拿分，蒙的也全对。'
    },
    {
      label: '元气签',
      title: '吃嘛嘛香',
      text: '愿你三餐有滋味，夜夜有好眠；想吃的饭不用排长队，想见的人刚好也惦记你。日子滚烫，万事顺意。'
    },
    {
      label: '贵人签',
      title: '队友靠谱',
      text: '新的一年，愿你遇到的人都真诚，并肩的人都靠谱。当然，最靠谱的那个已经在这封信里落款了。'
    },
    {
      label: '大吉签',
      title: '说走就走',
      text: '愿你想去的地方都有路，想做的事都有回响。钱包鼓一点，烦恼少一点，说走就走的勇气永远多一点。'
    },
    {
      label: '上上签',
      title: '好哥们一辈子',
      text: '同学是缘分，好哥们是自己选的。签的有效期是一辈子：有福同享，有事你喊一声，我一直都在。'
    }
  ];

  function pickFortuneIndex() {
    let index = 0;
    if (window.crypto && window.crypto.getRandomValues) {
      const buffer = new Uint32Array(1);
      window.crypto.getRandomValues(buffer);
      index = buffer[0] % FORTUNES.length;
    } else {
      index = Math.floor(Math.random() * FORTUNES.length);
    }
    if (FORTUNES.length > 1 && index === lastFortuneIndex) {
      index = (index + 1 + Math.floor(Math.random() * (FORTUNES.length - 1))) % FORTUNES.length;
    }
    lastFortuneIndex = index;
    return index;
  }

  function renderFortune(index, animate = false) {
    const fortune = FORTUNES[index];
    fortuneLabel.textContent = fortune.label;
    fortuneNo.textContent = `NO. ${String(index + 1).padStart(2, '0')} / ${String(FORTUNES.length).padStart(2, '0')}`;
    fortuneTitle.textContent = fortune.title;
    fortuneText.textContent = fortune.text;
    if (animate && !reduceMotion.matches && typeof fortuneCard.animate === 'function') {
      fortuneCard.animate(
        [
          { opacity: 0.45, transform: 'translateY(5px) scale(.985)' },
          { opacity: 1, transform: 'translateY(0) scale(1)' }
        ],
        { duration: 360, easing: 'cubic-bezier(.2, .8, .3, 1)' }
      );
    }
  }

  function openFortune() {
    if (fortuneDialog.open) return;
    fortuneDialog.returnValue = '';
    renderFortune(pickFortuneIndex(), false);
    document.documentElement.classList.add('modal-open');
    if (typeof fortuneDialog.showModal === 'function') {
      try { fortuneDialog.showModal(); } catch (_) { fortuneDialog.setAttribute('open', ''); }
    } else {
      fortuneDialog.setAttribute('open', '');
    }
  }

  function closeFortune(value) {
    if (!fortuneDialog.open) return;
    if (typeof fortuneDialog.close === 'function') fortuneDialog.close(value || 'dismiss');
    else { fortuneDialog.removeAttribute('open'); onFortuneClosed(value || 'dismiss'); }
  }

  function onFortuneClosed(value) {
    document.documentElement.classList.remove('modal-open');
    if (value === 'accept') {
      window.setTimeout(() => showToast('好运已收下，圣诞快乐！'), 80);
    }
  }

  fortuneDialog.addEventListener('close', () => onFortuneClosed(fortuneDialog.returnValue || 'dismiss'));
  fortuneDialog.addEventListener('click', (event) => {
    if (event.target === fortuneDialog) closeFortune('dismiss');
  });
  fortuneClose.addEventListener('click', () => closeFortune('dismiss'));
  fortuneAccept.addEventListener('click', () => closeFortune('accept'));
  fortuneAgain.addEventListener('click', () => renderFortune(pickFortuneIndex(), true));
  if (fortuneText) fortuneText.setAttribute('aria-live', 'polite');

  /* ── Copy link ────────────────────────────────────────────────────────── */
  async function copyLink() {
    const url = window.location.href.split('#')[0];
    let copied = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(url);
        copied = true;
      }
    } catch (_) { copied = false; }

    if (!copied) {
      const area = document.createElement('textarea');
      area.value = url;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.left = '-9999px';
      area.style.top = '0';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.focus();
      area.select();
      try { copied = document.execCommand('copy'); } catch (_) { copied = false; }
      area.remove();
    }

    showToast(copied ? '贺卡链接已复制，去分享这份好运气吧 ✦' : '复制没有成功，可以手动复制地址栏里的链接');
  }

  shareBtn.addEventListener('click', copyLink);

  /* ── Snow: page flurries + snow kept inside the globe ─────────────────── */
  const TAU = Math.PI * 2;
  const pageCanvas = $('#pageSnow');
  const globeCanvas = $('#globeSnow');
  const pageCtx = pageCanvas ? pageCanvas.getContext('2d') : null;
  const globeCtx = globeCanvas ? globeCanvas.getContext('2d') : null;

  const snowState = { burst: 0 };
  let ambientRunning = false;
  let rafId = 0;
  let lastFrame = 0;
  let pageSize = { w: 0, h: 0 };
  let globeSize = { w: 0, h: 0 };

  function createParticles(count, factory) {
    return Array.from({ length: count }, factory);
  }

  const pageFlakes = createParticles(84, () => {
    const depth = Math.random();
    return {
      x: Math.random(),
      y: Math.random(),
      r: 0.65 + depth * 2.25,
      vy: 9 + depth * 34,
      drift: 5 + depth * 18,
      phase: Math.random() * TAU,
      flutter: 0.35 + Math.random() * 0.8,
      alpha: 0.26 + depth * 0.46,
      warm: Math.random() < 0.22
    };
  });

  const globeFlakes = createParticles(56, () => ({
    x: Math.random(),
    y: Math.random(),
    rn: 0.0012 + Math.random() * 0.0032,
    vy: 0.06 + Math.random() * 0.15,
    drift: 0.006 + Math.random() * 0.018,
    phase: Math.random() * TAU,
    flutter: 0.5 + Math.random() * 0.9,
    alpha: 0.4 + Math.random() * 0.52,
    warm: Math.random() < 0.25
  }));

  function resizeCanvases() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    function size(canvas, ctx, sizeObj) {
      if (!canvas || !ctx) return;
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(0, rect.width);
      const h = Math.max(0, rect.height);
      if (w < 1 || h < 1) return;
      sizeObj.w = w;
      sizeObj.h = h;
      const pixelW = Math.max(1, Math.round(w * dpr));
      const pixelH = Math.max(1, Math.round(h * dpr));
      if (canvas.width !== pixelW || canvas.height !== pixelH) {
        canvas.width = pixelW;
        canvas.height = pixelH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    size(pageCanvas, pageCtx, pageSize);
    size(globeCanvas, globeCtx, globeSize);
  }

  function drawPageFlakes(ctx, dt, time, frozen) {
    const { w, h } = pageSize;
    if (!ctx || w < 1 || h < 1) return;
    ctx.clearRect(0, 0, w, h);
    for (const f of pageFlakes) {
      if (!frozen) {
        f.y += (f.vy / Math.max(h, 360)) * dt;
        f.x += (Math.sin(time * f.flutter + f.phase) * f.drift * dt) / w;
        if (f.y > 1.035) { f.y = -0.035; f.x = Math.random(); }
        if (f.x < -0.02) f.x = 1.02;
        else if (f.x > 1.02) f.x = -0.02;
      }
      ctx.globalAlpha = f.alpha * (frozen ? 0.8 : 0.74 + 0.26 * Math.sin(time * f.flutter + f.phase));
      ctx.fillStyle = f.warm ? '#fff1ce' : '#f1faf8';
      ctx.beginPath();
      ctx.arc(f.x * w, f.y * h, f.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawGlobeFlakes(ctx, dt, time, frozen) {
    const { w, h } = globeSize;
    if (!ctx || w < 1 || h < 1) return;
    ctx.clearRect(0, 0, w, h);

    if (!frozen && snowState.burst > 0.005) {
      snowState.burst = Math.max(0, snowState.burst - dt / 1.75);
    }

    const burst = frozen ? 0 : snowState.burst;
    const omega = burst * burst * 8.2;

    for (const f of globeFlakes) {
      if (!frozen) {
        f.y += f.vy * dt;
        f.x += Math.sin(time * f.flutter + f.phase) * f.drift * dt;

        if (omega > 0.01) {
          // Orbit gently around the heart of the village for a swirling snow globe shake.
          const cx = 0.5, cy = 0.43;
          const dx = f.x - cx, dy = f.y - cy;
          const angle = omega * dt;
          const cos = Math.cos(angle), sin = Math.sin(angle);
          f.x = cx + dx * cos - dy * sin;
          f.y = cy + dx * sin + dy * cos + dt * 0.02;
        }

        if (f.y > 1.035) { f.y = -0.035; f.x = Math.random(); }
        else if (f.y < -0.08) f.y = 1.015;
        if (f.x < -0.04) f.x = 1.03;
        else if (f.x > 1.04) f.x = -0.03;
      }

      const radius = Math.max(0.55, f.rn * w);
      ctx.globalAlpha = f.alpha * (frozen ? 0.8 : 0.76 + 0.24 * Math.sin(time * f.flutter * 1.3 + f.phase));
      ctx.fillStyle = f.warm ? '#ffe9b9' : '#f9fdf8';
      ctx.beginPath();
      ctx.arc(f.x * w, f.y * h, radius, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawStaticSnow() {
    drawPageFlakes(pageCtx, 0, 0, true);
    drawGlobeFlakes(globeCtx, 0, 0, true);
  }

  function tick(now) {
    if (!ambientRunning) return;
    const dt = Math.min(0.045, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;
    const time = now / 1000;
    drawPageFlakes(pageCtx, dt, time, false);
    drawGlobeFlakes(globeCtx, dt, time, false);
    rafId = window.requestAnimationFrame(tick);
  }

  function startSnow() {
    if (!pageCtx && !globeCtx) return;
    resizeCanvases();
    if (reduceMotion.matches) {
      ambientRunning = false;
      window.cancelAnimationFrame(rafId);
      drawStaticSnow();
      return;
    }
    if (ambientRunning) return;
    ambientRunning = true;
    lastFrame = window.performance.now();
    rafId = window.requestAnimationFrame(tick);
  }

  function stopSnow() {
    ambientRunning = false;
    window.cancelAnimationFrame(rafId);
  }

  function burstSnow(strength = 1) {
    snowState.burst = Math.min(1.25, Math.max(snowState.burst, strength));
    if (reduceMotion.matches) drawStaticSnow();
  }

  let resizeDebounce = 0;
  function onResize() {
    window.clearTimeout(resizeDebounce);
    resizeDebounce = window.setTimeout(() => {
      resizeCanvases();
      if (reduceMotion.matches) drawStaticSnow();
    }, 80);
  }
  window.addEventListener('resize', onResize, { passive: true });
  window.addEventListener('orientationchange', onResize, { passive: true });

  if (typeof ResizeObserver === 'function' && globeGlass) {
    const ro = new ResizeObserver(() => {
      resizeCanvases();
      if (reduceMotion.matches) drawStaticSnow();
    });
    ro.observe(globeGlass);
  }

  function applyMotionPreference() {
    if (reduceMotion.matches) {
      stopSnow();
      resizeCanvases();
      drawStaticSnow();
    } else {
      startSnow();
    }
  }

  if (typeof reduceMotion.addEventListener === 'function') {
    reduceMotion.addEventListener('change', applyMotionPreference);
  } else if (typeof reduceMotion.addListener === 'function') {
    reduceMotion.addListener(applyMotionPreference);
  }

  /* ── Boot ─────────────────────────────────────────────────────────────── */
  document.body.dataset.state = 'cover';
  // Make sure reduced-motion visitors can never bump into a hidden focus target.
  setInert(coverPanel, false);
  setInert(letter, true);

  // Wait one frame for fonts/layout to settle, then bring the snow to life.
  window.requestAnimationFrame(() => {
    resizeCanvases();
    startSnow();
  });

  // A tiny nicety for testing / sharing: /?open or #letter can open the letter directly.
  if (new URLSearchParams(window.location.search).has('open') || window.location.hash === '#letter') {
    window.setTimeout(() => openLetter({ focus: false }), 60);
  }
})();

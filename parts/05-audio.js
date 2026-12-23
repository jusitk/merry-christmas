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

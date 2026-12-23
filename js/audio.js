/**
 * Synthesized Web Audio sound engine with temporary Sound Lab profiles
 * so we can audition escalating ticking beats + final buzzers and pick ONE winner.
 * Zero external audio files — works 100% offline.
 */

export const TICK_PROFILES = [
  {
    id: "fallon_disc",
    name: "Jimmy Fallon / Electronic Disc",
    icon: "📺",
    desc: "Crisp Hasbro Catch Phrase piezo beeps → frantic rapid-fire",
    defaultBuzzer: "fallon",
  },
  {
    id: "tv_heartbeat",
    name: "TV Show Heartbeat Clock",
    icon: "⏱️",
    desc: "Two-tone tick-tock with racing bass pulse",
    defaultBuzzer: "fallon",
  },
  {
    id: "hot_potato_bomb",
    name: "Hot-Potato Bomb Beep",
    icon: "💣",
    desc: "Sharp countdown chirp climbing into panic speed",
    defaultBuzzer: "hasbro",
  },
  {
    id: "cairo_tabla",
    name: "Cairo Tabla Pulse",
    icon: "🥁",
    desc: "Egyptian dum-tak beat speeding into a frantic drum roll",
    defaultBuzzer: "stadium",
  },
  {
    id: "original_v1",
    name: "Original Synth (v1)",
    icon: "🎛️",
    desc: "Saved first prototype ticking beat",
    defaultBuzzer: "original",
  },
];

export const BUZZER_PRESETS = [
  { id: "fallon", name: "Fallon TV Buzzer", icon: "📺" },
  { id: "hasbro", name: "Electronic Disc", icon: "📟" },
  { id: "failhorn", name: "Buzzer + Sad Brass", icon: "🎺" },
  { id: "stadium", name: "Cairo Airhorn", icon: "📣" },
  { id: "original", name: "Original (v1)", icon: "🎛️" },
];

const TICK_STORAGE_KEY = "catchphrase_eg_tick_v1";
const BUZZER_STORAGE_KEY = "catchphrase_eg_buzzer_v1";

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.tickId = this._loadSaved(TICK_STORAGE_KEY, TICK_PROFILES, "fallon_disc");
    this.buzzerId = this._loadSaved(BUZZER_STORAGE_KEY, BUZZER_PRESETS, "fallon");
    this._tickStep = 0;
    this._previewTimers = [];
  }

  _loadSaved(key, list, fallback) {
    try {
      const saved = localStorage.getItem(key);
      if (saved && list.some((p) => p.id === saved)) return saved;
    } catch {
      // Ignore storage errors
    }
    return fallback;
  }

  setTickProfile(id, syncDefaultBuzzer = false) {
    const profile = TICK_PROFILES.find((p) => p.id === id);
    if (!profile) return;
    this.tickId = id;
    this._tickStep = 0;
    try {
      localStorage.setItem(TICK_STORAGE_KEY, id);
    } catch {
      // Ignore
    }
    if (syncDefaultBuzzer && profile.defaultBuzzer) {
      this.setBuzzer(profile.defaultBuzzer);
    }
  }

  setBuzzer(id) {
    if (!BUZZER_PRESETS.some((p) => p.id === id)) return;
    this.buzzerId = id;
    try {
      localStorage.setItem(BUZZER_STORAGE_KEY, id);
    } catch {
      // Ignore
    }
  }

  resetTickCounter() {
    this._tickStep = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  setEnabled(val) {
    this.enabled = Boolean(val);
    if (!this.enabled) this.cancelPreview();
  }

  cancelPreview() {
    this._previewTimers.forEach((t) => clearTimeout(t));
    this._previewTimers = [];
  }

  vibrate(pattern) {
    if (!this.enabled) return;
    if (navigator.vibrate) {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore unsupported browsers
      }
    }
  }

  _makeDistortionCurve(amount = 40) {
    const samples = 256;
    const curve = new Float32Array(samples);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  /**
   * Escalating tick sound depending on urgency stage (1..4) and active tick profile
   */
  playTick(stage = 1, overrideTickId = null) {
    if (!this.enabled || !this.ctx) return;
    const id = overrideTickId || this.tickId;
    const step = this._tickStep++;

    switch (id) {
      case "fallon_disc":
        this._tickFallonDisc(stage, step);
        break;
      case "tv_heartbeat":
        this._tickTvHeartbeat(stage, step);
        break;
      case "hot_potato_bomb":
        this._tickHotPotatoBomb(stage, step);
        break;
      case "cairo_tabla":
        this._tickCairoTabla(stage, step);
        break;
      case "original_v1":
      default:
        this._tickOriginalV1(stage);
        break;
    }
  }

  // ---- TICK 1: Jimmy Fallon / Hasbro Electronic Catch Phrase Disc ----
  // Iconic sharp electronic piezo "BEEP... BEEP... BEEP-BEEP-BEEP!"
  _tickFallonDisc(stage, step) {
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Slight alternating accent on frantic stages gives it that addictive urgent pulse
    const baseFreqs = { 1: 1280, 2: 1380, 3: 1520, 4: 1680 };
    const accent = stage >= 3 && step % 2 === 1 ? 1.08 : 1.0;
    const freq = (baseFreqs[stage] || 1320) * accent;
    const len = stage === 4 ? 0.048 : stage === 3 ? 0.058 : 0.068;
    const vol = { 1: 0.1, 2: 0.13, 3: 0.16, 4: 0.2 }[stage] || 0.12;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = "square";
    osc.frequency.setValueAtTime(freq, now);

    // Bandpass/lowpass sculpts harsh square into authentic handheld piezo speaker tone
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(freq * 1.15, now);
    filter.Q.setValueAtTime(1.8, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.004);
    gain.gain.setValueAtTime(vol * 0.9, now + len * 0.72);
    gain.gain.exponentialRampToValueAtTime(0.001, now + len);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + len + 0.015);
  }

  // ---- TICK 2: TV Game Show Clock + Racing Heartbeat ----
  _tickTvHeartbeat(stage, step) {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const isHigh = step % 2 === 0;

    // Crisp percussive clock click (alternating tick / tock)
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const highFreq = { 1: 980, 2: 1120, 3: 1260, 4: 1480 }[stage] || 1000;
    const lowFreq = { 1: 740, 2: 840, 3: 940, 4: 1120 }[stage] || 760;

    osc.type = "triangle";
    osc.frequency.setValueAtTime(isHigh ? highFreq : lowFreq, now);
    osc.frequency.exponentialRampToValueAtTime((isHigh ? highFreq : lowFreq) * 0.55, now + 0.032);

    const vol = { 1: 0.12, 2: 0.15, 3: 0.19, 4: 0.24 }[stage] || 0.14;
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.045);

    // Add tension heartbeat bass thump on stage 2+
    if (stage >= 2 && isHigh) {
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = "sine";
      sub.frequency.setValueAtTime(115, now);
      sub.frequency.exponentialRampToValueAtTime(48, now + 0.09);

      subGain.gain.setValueAtTime(stage >= 3 ? 0.24 : 0.15, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

      sub.connect(subGain);
      subGain.connect(ctx.destination);
      sub.start(now);
      sub.stop(now + 0.11);
    }
  }

  // ---- TICK 3: Hot-Potato Countdown Bomb Beep ----
  _tickHotPotatoBomb(stage, step) {
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const base = { 1: 1850, 2: 2050, 3: 2280, 4: 2550 }[stage] || 1900;
    const freq = base + (stage === 4 ? (step % 4) * 90 : 0);
    const len = stage >= 3 ? 0.042 : 0.055;
    const vol = { 1: 0.075, 2: 0.1, 3: 0.13, 4: 0.17 }[stage] || 0.09;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);

    // Add tiny sharp harmonic overtone for radar/bomb bite
    const osc2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    osc2.type = "triangle";
    osc2.frequency.setValueAtTime(freq * 1.5, now);
    g2.gain.setValueAtTime(vol * 0.3, now);
    g2.gain.exponentialRampToValueAtTime(0.001, now + len * 0.7);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.001, now + len);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc2.connect(g2);
    g2.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + len + 0.01);
    osc2.start(now);
    osc2.stop(now + len + 0.01);
  }

  // ---- TICK 4: Cairo Tabla / Darbuka Pulse ("DUM - TAK - TAK") ----
  _tickCairoTabla(stage, step) {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const isDum = step % 2 === 0;
    const volBoost = { 1: 0.85, 2: 1.0, 3: 1.15, 4: 1.3 }[stage] || 1;

    if (isDum) {
      // Deep resonant Darbuka "DUM"
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(78, now + 0.11);

      gain.gain.setValueAtTime(0.24 * volBoost, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.14);
    } else {
      // Crisp bright Darbuka "TAK" rim slap
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(620 + stage * 45, now);
      osc.frequency.exponentialRampToValueAtTime(290, now + 0.045);

      gain.gain.setValueAtTime(0.16 * volBoost, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.06);

      // Tiny crisp slap transient using short noise burst
      const bufSize = Math.floor(ctx.sampleRate * 0.025);
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / bufSize);
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.setValueAtTime(1800, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.1 * volBoost, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.025);

      noise.connect(hp);
      hp.connect(ng);
      ng.connect(ctx.destination);
      noise.start(now);
    }
  }

  // ---- TICK 5: Original Prototype Tick (v1) ----
  _tickOriginalV1(stage) {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    const freqs = { 1: 620, 2: 760, 3: 930, 4: 1180 };
    const volumes = { 1: 0.08, 2: 0.11, 3: 0.15, 4: 0.2 };

    osc.type = stage >= 3 ? "triangle" : "sine";
    osc.frequency.setValueAtTime(freqs[stage] || 700, now);
    osc.frequency.exponentialRampToValueAtTime((freqs[stage] || 700) * 0.72, now + 0.045);

    gain.gain.setValueAtTime(volumes[stage] || 0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  /**
   * Bright chime when team guesses correctly
   */
  playGotIt() {
    this.vibrate(35);
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;

    [587.33, 880].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const start = now + idx * 0.065;

      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.14, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.16);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + 0.17);
    });
  }

  /**
   * Soft downward blip on skip
   */
  playSkip() {
    this.vibrate(18);
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.11);

    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  /**
   * Play selected buzzer (or a specific preset ID for auditioning)
   */
  playBuzzer(overrideId = null) {
    this.unlock();
    this.vibrate([320, 70, 380]);
    if (!this.enabled || !this.ctx) return;

    const id = overrideId || this.buzzerId;
    switch (id) {
      case "fallon":
        this._buzzerFallonTV();
        break;
      case "hasbro":
        this._buzzerHasbroDisc();
        break;
      case "failhorn":
        this._buzzerFailHorn();
        break;
      case "stadium":
        this._buzzerStadiumAirhorn();
        break;
      case "original":
      default:
        this._buzzerOriginalV1();
        break;
    }
  }

  /**
   * Audition a full ~4.5s compressed countdown arc:
   * Calm (Stage 1) -> Faster (Stage 2) -> Fast (Stage 3) -> Frantic (Stage 4) -> Buzzer!
   */
  previewFullArc(tickId = null, buzzerId = null) {
    this.unlock();
    this.cancelPreview();
    this.resetTickCounter();
    if (!this.enabled) return;

    const chosenTick = tickId || this.tickId;
    const chosenBuzzer = buzzerId || this.buzzerId;

    const schedule = [
      // Stage 1: calm steady
      { delay: 0, stage: 1 },
      { delay: 750, stage: 1 },
      // Stage 2: picking up
      { delay: 1400, stage: 2 },
      { delay: 1850, stage: 2 },
      { delay: 2300, stage: 2 },
      // Stage 3: fast!
      { delay: 2640, stage: 3 },
      { delay: 2900, stage: 3 },
      { delay: 3160, stage: 3 },
      { delay: 3420, stage: 3 },
      // Stage 4: frantic panic!
      { delay: 3610, stage: 4 },
      { delay: 3750, stage: 4 },
      { delay: 3890, stage: 4 },
      { delay: 4030, stage: 4 },
      { delay: 4170, stage: 4 },
      { delay: 4310, stage: 4 },
    ];

    schedule.forEach(({ delay, stage }) => {
      this._previewTimers.push(setTimeout(() => this.playTick(stage, chosenTick), delay));
    });

    this._previewTimers.push(
      setTimeout(() => this.playBuzzer(chosenBuzzer), 4480)
    );
  }

  // ---- BUZZER 1: Fallon / Classic TV Game Show Buzzer ----
  _buzzerFallonTV() {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const duration = 1.05;

    const master = ctx.createGain();
    const shaper = ctx.createWaveShaper();
    shaper.curve = this._makeDistortionCurve(28);

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(520, now);
    filter.Q.setValueAtTime(1.1, now);

    const tones = [
      { freq: 92, type: "sawtooth", vol: 0.34 },
      { freq: 95.5, type: "sawtooth", vol: 0.3 },
      { freq: 184, type: "square", vol: 0.16 },
      { freq: 277, type: "sawtooth", vol: 0.14 },
      { freq: 415, type: "square", vol: 0.08 },
    ];

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.setValueAtTime(28, now);
    lfoGain.gain.setValueAtTime(0.14, now);
    lfo.connect(lfoGain);
    lfoGain.connect(master.gain);
    lfo.start(now);
    lfo.stop(now + duration + 0.05);

    master.gain.setValueAtTime(0.001, now);
    master.gain.linearRampToValueAtTime(0.55, now + 0.015);
    master.gain.setValueAtTime(0.52, now + duration * 0.78);
    master.gain.exponentialRampToValueAtTime(0.001, now + duration);

    tones.forEach(({ freq, type, vol }) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.linearRampToValueAtTime(freq * 0.97, now + duration);
      g.gain.setValueAtTime(vol, now);
      osc.connect(g);
      g.connect(shaper);
      osc.start(now);
      osc.stop(now + duration + 0.04);
    });

    shaper.connect(filter);
    filter.connect(master);
    master.connect(ctx.destination);
  }

  // ---- BUZZER 2: Electronic Catch Phrase Handheld Disc Alarm ----
  _buzzerHasbroDisc() {
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const pulses = [
      { start: 0, len: 0.12, f1: 1180, f2: 1560 },
      { start: 0.16, len: 0.12, f1: 1180, f2: 1560 },
      { start: 0.34, len: 0.68, f1: 880, f2: 1245 },
    ];

    pulses.forEach(({ start, len, f1, f2 }) => {
      [f1, f2].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = "square";
        osc.frequency.setValueAtTime(freq, now + start);
        if (len > 0.3) {
          osc.frequency.linearRampToValueAtTime(freq * 0.93, now + start + len);
        }

        filter.type = "lowpass";
        filter.frequency.setValueAtTime(2600, now + start);

        gain.gain.setValueAtTime(0.001, now + start);
        gain.gain.linearRampToValueAtTime(idx === 0 ? 0.14 : 0.1, now + start + 0.01);
        gain.gain.setValueAtTime(idx === 0 ? 0.13 : 0.09, now + start + len * 0.8);
        gain.gain.exponentialRampToValueAtTime(0.001, now + start + len);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + start);
        osc.stop(now + start + len + 0.02);
      });
    });
  }

  // ---- BUZZER 3: Short TV Buzz + Comical Sad Brass Fail ----
  _buzzerFailHorn() {
    const ctx = this.ctx;
    const now = ctx.currentTime;

    [98, 147, 220].forEach((freq) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.36);
    });

    const notes = [
      { start: 0.36, len: 0.24, freq: 233.08, endFreq: 228 },
      { start: 0.62, len: 0.24, freq: 220.0, endFreq: 215 },
      { start: 0.88, len: 0.24, freq: 207.65, endFreq: 202 },
      { start: 1.14, len: 0.62, freq: 196.0, endFreq: 184 },
    ];

    notes.forEach((n, i) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(n.freq, now + n.start);
      osc.frequency.linearRampToValueAtTime(n.endFreq, now + n.start + n.len);

      filter.type = "lowpass";
      filter.Q.setValueAtTime(3.2, now + n.start);
      filter.frequency.setValueAtTime(380, now + n.start);
      filter.frequency.exponentialRampToValueAtTime(1150, now + n.start + 0.08);
      filter.frequency.exponentialRampToValueAtTime(420, now + n.start + n.len);

      gain.gain.setValueAtTime(0.001, now + n.start);
      gain.gain.linearRampToValueAtTime(0.22, now + n.start + 0.025);
      gain.gain.setValueAtTime(0.2, now + n.start + n.len * 0.72);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.start + n.len);

      if (i === notes.length - 1) {
        const vib = ctx.createOscillator();
        const vibGain = ctx.createGain();
        vib.frequency.setValueAtTime(6.5, now + n.start);
        vibGain.gain.setValueAtTime(5.5, now + n.start);
        vib.connect(vibGain);
        vibGain.connect(osc.frequency);
        vib.start(now + n.start);
        vib.stop(now + n.start + n.len + 0.02);
      }

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.len + 0.03);
    });
  }

  // ---- BUZZER 4: Cairo Stadium Airhorn ----
  _buzzerStadiumAirhorn() {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const duration = 0.95;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(980, now);
    filter.Q.setValueAtTime(0.85, now);

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.001, now);
    master.gain.linearRampToValueAtTime(0.36, now + 0.02);
    master.gain.setValueAtTime(0.34, now + duration * 0.76);
    master.gain.exponentialRampToValueAtTime(0.001, now + duration);

    const hornFreqs = [349.23, 440, 523.25, 698.46, 704];
    hornFreqs.forEach((f) => {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(f * 0.93, now);
      osc.frequency.exponentialRampToValueAtTime(f, now + 0.045);
      osc.frequency.setValueAtTime(f, now + duration * 0.8);
      osc.frequency.linearRampToValueAtTime(f * 0.96, now + duration);

      osc.connect(filter);
      osc.start(now);
      osc.stop(now + duration + 0.03);
    });

    filter.connect(master);
    master.connect(ctx.destination);
  }

  // ---- BUZZER 5: Original Prototype Buzzer (v1) ----
  _buzzerOriginalV1() {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const duration = 0.85;

    [138, 146, 207].forEach((freq) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.linearRampToValueAtTime(freq * 0.92, now + duration);

      gain.gain.setValueAtTime(0.12, now);
      gain.gain.setValueAtTime(0.12, now + duration * 0.72);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    });
  }

  /**
   * Celebratory victory fanfare
   */
  playVictory() {
    this.vibrate([80, 60, 80, 60, 220]);
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];

    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const start = now + i * 0.11;
      const len = i === notes.length - 1 ? 0.5 : 0.18;

      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.16, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + len);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + len + 0.02);
    });
  }
}

export const sound = new SoundEngine();

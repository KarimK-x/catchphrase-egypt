/**
 * Signature Web Audio engine & haptics for Catchphrase: Egyptian Edition.
 * - Escalating ticker: Jimmy Fallon / Electronic Disc piezo pulse
 * - Final buzzer: Signature Original v1 horn (extended slightly for punch)
 * Zero external audio assets — works 100% offline.
 */

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this._tickStep = 0;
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

  /**
   * Escalating Jimmy Fallon / Electronic Disc piezo tick (stages 1..4)
   */
  playTick(stage = 1) {
    if (!this.enabled || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const step = this._tickStep++;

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
   * Signature Final Buzzer (Original v1, slightly extended to 1.18s)
   */
  playBuzzer() {
    this.unlock();
    this.vibrate([360, 70, 440]);
    if (!this.enabled || !this.ctx) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const duration = 1.18;

    [138, 146, 207].forEach((freq) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.linearRampToValueAtTime(freq * 0.91, now + duration);

      gain.gain.setValueAtTime(0.125, now);
      gain.gain.setValueAtTime(0.125, now + duration * 0.76);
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

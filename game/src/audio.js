// Tidewheel GP sound: tiny WebAudio synth — engine hum, pickups, hits, fanfares.
// No audio files, no network. Starts only after a user gesture; M mutes.

export class SoundBank {
  constructor() { this.ctx = null; this.muted = false; this.engine = null; this.engineGain = null; }
  unlock() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    try {
      this.ctx = new AudioContext();
      this.engine = this.ctx.createOscillator();
      this.engineGain = this.ctx.createGain();
      this.engine.type = 'sawtooth'; this.engine.frequency.value = 55;
      this.engineGain.gain.value = 0;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = 420;
      this.engine.connect(filter).connect(this.engineGain).connect(this.ctx.destination);
      this.engine.start();
    } catch { this.ctx = null; }
  }
  setEngine(speedRatio, racing) {
    if (!this.ctx || !this.engine) return;
    const t = this.ctx.currentTime;
    this.engine.frequency.setTargetAtTime(52 + speedRatio * 118, t, 0.08);
    this.engineGain.gain.setTargetAtTime(this.muted || !racing ? 0 : 0.018 + speedRatio * 0.02, t, 0.1);
  }
  tone(freq, dur = 0.14, type = 'sine', vol = 0.12, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }
  pickup() { this.tone(880, 0.12, 'sine', 0.12, 1320); this.tone(1320, 0.16, 'sine', 0.09, null, 0.07); }
  boost() { this.tone(300, 0.4, 'sawtooth', 0.07, 980); }
  hit() { this.tone(220, 0.28, 'square', 0.1, 70); }
  shieldPop() { this.tone(620, 0.2, 'triangle', 0.12, 240); }
  count(final) { this.tone(final ? 1046 : 523, final ? 0.5 : 0.18, 'triangle', 0.16); }
  lap() { [659, 880].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.12, null, i * 0.11)); }
  fanfare() { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this.tone(f, 0.32, 'triangle', 0.13, null, i * 0.15)); }
  click() { this.tone(700, 0.07, 'triangle', 0.08); }
}

// audio.js — all sound is synthesised with WebAudio, no audio files: a
// puttering radial engine that follows the throttle, spray hiss from a
// filtered noise buffer, a two-note chime when a field is finished, and a
// dull thud for bird strikes and hard arrivals.

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  init() {
    if (this.ctx) { this.ctx.resume && this.ctx.resume(); return; }
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.ctx = ctx;
      // engine: sawtooth through a lowpass, pitch tracks throttle
      this.engineOsc = ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 52;
      this.engineFilter = ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 320;
      this.engineGain = ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(this.engineFilter).connect(this.engineGain).connect(ctx.destination);
      this.engineOsc.start();
      // spray hiss: looped noise through a bandpass
      const len = ctx.sampleRate * 1.2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
      this.spraySrc = ctx.createBufferSource();
      this.spraySrc.buffer = buf;
      this.spraySrc.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 0.6;
      this.sprayGain = ctx.createGain();
      this.sprayGain.gain.value = 0;
      this.spraySrc.connect(bp).connect(this.sprayGain).connect(ctx.destination);
      this.spraySrc.start();
    } catch (err) {
      this.ctx = null; // headless or blocked: fly silent
    }
  }

  update(throttle, spraying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const eg = this.muted ? 0 : 0.05 + throttle * 0.075;
    this.engineGain.gain.setTargetAtTime(eg, t, 0.08);
    this.engineOsc.frequency.setTargetAtTime(50 + throttle * 46, t, 0.1);
    this.engineFilter.frequency.setTargetAtTime(280 + throttle * 420, t, 0.1);
    this.sprayGain.gain.setTargetAtTime(!this.muted && spraying ? 0.055 : 0, t, 0.05);
  }

  blip(freq, dur, gain = 0.12, when = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    const t0 = ctx.currentTime + when;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  chime() { this.blip(660, 0.35, 0.12); this.blip(990, 0.5, 0.12, 0.11); }
  refill() { this.blip(440, 0.2, 0.08); this.blip(560, 0.25, 0.08, 0.09); }

  thud() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 220;
    const g = ctx.createGain();
    const t0 = ctx.currentTime;
    g.gain.setValueAtTime(0.4, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.28);
    src.connect(lp).connect(g).connect(ctx.destination);
    src.start(t0); src.stop(t0 + 0.3);
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }
}

// Sound, synthesised live with WebAudio: no audio files, no network. An
// engine hum that rises with speed, a skid hiss, countdown beeps and a
// little finish fanfare. Everything starts on a user gesture.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.skidGain = null;
    this.muted = false;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    // Engine: two detuned saws through a low-pass filter.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    const sub = this.ctx.createOscillator();
    sub.type = 'square';
    sub.frequency.value = 55;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    const subGain = this.ctx.createGain();
    subGain.gain.value = 0.4;
    this.engineOsc.connect(filter);
    sub.connect(subGain);
    subGain.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);
    this.engineOsc.start();
    sub.start();
    this.engineSub = sub;
    // Skid: looped noise through a band-pass, silent until a drift.
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1100;
    this.skidGain = this.ctx.createGain();
    this.skidGain.gain.value = 0;
    noise.connect(band);
    band.connect(this.skidGain);
    this.skidGain.connect(this.ctx.destination);
    noise.start();
  }

  setEngine(speedFraction, racing) {
    if (!this.ctx || this.muted) {
      if (this.engineGain) this.engineGain.gain.value = 0;
      if (this.skidGain) this.skidGain.gain.value = 0;
      return;
    }
    const freq = 70 + speedFraction * 220;
    this.engineOsc.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.05);
    this.engineSub.frequency.setTargetAtTime(freq / 2, this.ctx.currentTime, 0.05);
    this.engineGain.gain.setTargetAtTime(racing ? 0.05 + speedFraction * 0.05 : 0.02, this.ctx.currentTime, 0.1);
  }

  setSkid(drifting) {
    if (!this.ctx) return;
    this.skidGain.gain.setTargetAtTime(this.muted || !drifting ? 0 : 0.09, this.ctx.currentTime, 0.05);
  }

  beep(freq, when, length = 0.12) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + length + 0.02);
  }

  countdown() {
    this.beep(440, 0);
    this.beep(440, 0.7);
    this.beep(440, 1.4);
    this.beep(880, 2.1, 0.35);
  }

  fanfare() {
    [523, 659, 784, 1047].forEach((f, i) => this.beep(f, i * 0.14, 0.22));
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) {
      if (this.engineGain) this.engineGain.gain.value = 0;
      if (this.skidGain) this.skidGain.gain.value = 0;
    }
    return this.muted;
  }
}

// Lightweight procedural Web Audio synthesizer for all games
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  _ensure() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(flag) {
    this.muted = Boolean(flag);
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, duration = 0.08, type = 'sine', volume = 0.08, slideTo = null) {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  noise(duration = 0.12, volume = 0.08) {
    const ctx = this._ensure();
    if (!ctx) return;
    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    source.connect(gain);
    gain.connect(ctx.destination);
    source.start();
  }

  click() {
    this.tone(520, 0.045, 'triangle', 0.05, 680);
  }

  shoot() {
    this.tone(240, 0.07, 'sawtooth', 0.07, 70);
    this.noise(0.05, 0.05);
  }

  laser() {
    this.tone(860, 0.09, 'square', 0.045, 220);
  }

  explosion() {
    this.noise(0.24, 0.12);
    this.tone(110, 0.22, 'sawtooth', 0.08, 32);
  }

  coin() {
    this.tone(740, 0.07, 'sine', 0.06, 980);
    setTimeout(() => this.tone(1120, 0.1, 'sine', 0.06), 55);
  }

  jump() {
    this.tone(260, 0.11, 'triangle', 0.06, 540);
  }

  crash() {
    this.noise(0.16, 0.1);
    this.tone(150, 0.14, 'square', 0.06, 55);
  }

  sirenBlip() {
    this.tone(680, 0.14, 'sine', 0.03, 920);
  }

  goal() {
    this.tone(440, 0.1, 'triangle', 0.07);
    setTimeout(() => this.tone(660, 0.12, 'triangle', 0.07), 90);
    setTimeout(() => this.tone(880, 0.22, 'triangle', 0.08), 180);
  }

  gameOver() {
    this.tone(330, 0.14, 'sawtooth', 0.06, 260);
    setTimeout(() => this.tone(240, 0.16, 'sawtooth', 0.06, 170), 140);
    setTimeout(() => this.tone(160, 0.28, 'sawtooth', 0.06, 95), 290);
  }
}

export const sfx = new SoundEngine();
